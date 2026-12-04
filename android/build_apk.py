#!/usr/bin/env python3
"""Đóng gói Quản lý thu chi thành APK Android mà không cần Android SDK/Gradle.

Cách làm: tự sinh AndroidManifest.xml dạng nhị phân (AXML) và resources.arsc tối giản (chỉ có icon),
biên dịch Java bằng javac (android.jar API 34), chuyển sang dex bằng dx, gói zip (căn lề 4 byte) rồi ký v2 bằng apksig.

Dùng:  python3 android/build_apk.py --tools <thư mục chứa android.jar, dalvik-dx-*.jar, apksig-*.jar>
       --keystore <file .p12>  (mật khẩu trong biến MMC_STOREPASS) [--out dist-android/my-money-cafe.apk]
Yêu cầu chạy `npm run build` trước (lấy thư mục dist/).
"""
import argparse
import glob
import os
import shutil
import struct
import subprocess
import tempfile
import zipfile
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PKG = 'vn.mymoneycafe.app'
VERSION_CODE = 12
VERSION_NAME = '1.10.0'
MIN_SDK, TARGET_SDK = 24, 34

# ID thuộc tính framework (lấy từ android.R.attr trong android.jar API 34)
ATTR = {
    'theme': 0x01010000, 'label': 0x01010001, 'icon': 0x01010002, 'name': 0x01010003,
    'exported': 0x01010010, 'authorities': 0x01010018, 'grantUriPermissions': 0x0101001b,
    'launchMode': 0x0101001d, 'configChanges': 0x0101001f, 'minSdkVersion': 0x0101020c,
    'versionCode': 0x0101021b, 'versionName': 0x0101021c, 'windowSoftInputMode': 0x0101022b,
    'targetSdkVersion': 0x01010270, 'allowBackup': 0x01010280, 'hardwareAccelerated': 0x010102d3,
    'usesCleartextTraffic': 0x010104ec,
}
THEME_MATERIAL_LIGHT_NOACTIONBAR = 0x01030241
ICON_RES = 0x7f010000  # mipmap/ic_launcher
ANDROID_NS = 'http://schemas.android.com/apk/res/android'

T_REF, T_STRING, T_INT_DEC, T_INT_HEX, T_BOOL = 0x01, 0x03, 0x10, 0x11, 0x12


def manifest_tree():
    A = lambda name, t, v: ('android', name, t, v)  # noqa: E731
    return ('manifest', [(None, 'package', T_STRING, PKG), A('versionCode', T_INT_DEC, VERSION_CODE), A('versionName', T_STRING, VERSION_NAME)], [
        ('uses-sdk', [A('minSdkVersion', T_INT_DEC, MIN_SDK), A('targetSdkVersion', T_INT_DEC, TARGET_SDK)], []),
        ('uses-permission', [A('name', T_STRING, 'android.permission.INTERNET')], []),
        ('application', [
            A('theme', T_REF, THEME_MATERIAL_LIGHT_NOACTIONBAR), A('label', T_STRING, 'Quản lý thu chi'), A('icon', T_REF, ICON_RES),
            A('allowBackup', T_BOOL, False), A('hardwareAccelerated', T_BOOL, True), A('usesCleartextTraffic', T_BOOL, False),
        ], [
            ('activity', [
                A('name', T_STRING, PKG + '.MainActivity'), A('exported', T_BOOL, True), A('launchMode', T_INT_DEC, 2),
                # orientation|keyboardHidden|screenSize|smallestScreenSize|screenLayout|uiMode
                A('configChanges', T_INT_HEX, 0x0080 | 0x0020 | 0x0400 | 0x0800 | 0x0100 | 0x0200),
                A('windowSoftInputMode', T_INT_HEX, 0x10),
            ], [
                ('intent-filter', [], [
                    ('action', [A('name', T_STRING, 'android.intent.action.MAIN')], []),
                    ('category', [A('name', T_STRING, 'android.intent.category.LAUNCHER')], []),
                ]),
            ]),
            ('provider', [
                A('name', T_STRING, PKG + '.CameraProvider'), A('exported', T_BOOL, False),
                A('authorities', T_STRING, PKG + '.camera'), A('grantUriPermissions', T_BOOL, True),
            ], []),
        ]),
    ])


# ---------------- Nhị phân AXML / ARSC ----------------
def string_pool(strings):
    """String pool UTF-16 (định dạng chuẩn của aapt)."""
    offsets, data = [], b''
    for s in strings:
        offsets.append(len(data))
        u = s.encode('utf-16-le')
        n = len(u) // 2
        if n > 0x7FFF:
            data += struct.pack('<HH', 0x8000 | (n >> 16), n & 0xFFFF)
        else:
            data += struct.pack('<H', n)
        data += u + b'\x00\x00'
    while len(data) % 4:
        data += b'\x00'
    header_size = 28
    strings_start = header_size + 4 * len(strings)
    body = b''.join(struct.pack('<I', o) for o in offsets) + data
    size = header_size + len(body)
    return struct.pack('<HHIIIIII', 0x0001, header_size, size, len(strings), 0, 0, strings_start, 0) + body


def build_axml(tree):
    # Gom chuỗi: tên thuộc tính android có resource id phải đứng đầu, đúng thứ tự resource map
    attr_names = []

    def walk(node):
        _, attrs, children = node
        for ns, name, _, _ in attrs:
            if ns == 'android' and name not in attr_names:
                attr_names.append(name)
        for c in children:
            walk(c)

    walk(tree)
    attr_names.sort(key=lambda n: ATTR[n])
    strings = list(attr_names)

    def idx(s):
        if s not in strings:
            strings.append(s)
        return strings.index(s)

    for s in ('android', ANDROID_NS):
        idx(s)
    body = []
    line = [1]

    def emit(node):
        tag, attrs, children = node
        enc_attrs = []
        for ns, name, t, v in sorted(attrs, key=lambda a: ATTR.get(a[1], 0x7FFFFFFF) if a[0] == 'android' else 0x7FFFFFFF):
            ns_i = idx(ANDROID_NS) if ns == 'android' else 0xFFFFFFFF
            name_i = idx(name)
            if t == T_STRING:
                raw = idx(v)
                data = raw
            elif t == T_BOOL:
                raw, data = 0xFFFFFFFF, 0xFFFFFFFF if v else 0
            else:
                raw, data = 0xFFFFFFFF, v
            enc_attrs.append(struct.pack('<IIIHBBI', ns_i, name_i, raw, 8, 0, t, data))
        ext = struct.pack('<IIHHHHHH', 0xFFFFFFFF, idx(tag), 0x14, 0x14, len(enc_attrs), 0, 0, 0)
        chunk = ext + b''.join(enc_attrs)
        body.append(struct.pack('<HHIII', 0x0102, 16, 16 + len(chunk), line[0], 0xFFFFFFFF) + chunk)
        line[0] += 1
        for c in children:
            emit(c)
        body.append(struct.pack('<HHIIIII', 0x0103, 16, 24, line[0], 0xFFFFFFFF, 0xFFFFFFFF, idx(tag)))
        line[0] += 1

    # đảm bảo mọi chuỗi đã có trong pool trước khi đóng gói
    emit(tree)
    ns_start = struct.pack('<HHIIIII', 0x0100, 16, 24, 1, 0xFFFFFFFF, idx('android'), idx(ANDROID_NS))
    ns_end = struct.pack('<HHIIIII', 0x0101, 16, 24, line[0], 0xFFFFFFFF, idx('android'), idx(ANDROID_NS))
    pool = string_pool(strings)
    resmap_ids = b''.join(struct.pack('<I', ATTR[n]) for n in attr_names)
    resmap = struct.pack('<HHI', 0x0180, 8, 8 + len(resmap_ids)) + resmap_ids
    content = pool + resmap + ns_start + b''.join(body) + ns_end
    return struct.pack('<HHI', 0x0003, 8, 8 + len(content)) + content


def build_arsc(icon_path):
    gpool = string_pool([icon_path])
    type_pool = string_pool(['mipmap'])
    key_pool = string_pool(['ic_launcher'])
    # typeSpec
    type_spec = struct.pack('<HHIBBHI', 0x0202, 16, 16 + 4, 1, 0, 0, 1) + struct.pack('<I', 0)
    # type (cấu hình mặc định)
    config = struct.pack('<I', 64) + b'\x00' * 60
    header_size = 8 + 1 + 1 + 2 + 4 + 4 + len(config)
    entries_start = header_size + 4
    entry = struct.pack('<HHI', 8, 0, 0) + struct.pack('<HBBI', 8, 0, T_STRING, 0)
    type_chunk_body = struct.pack('<BBHII', 1, 0, 0, 1, entries_start) + config + struct.pack('<I', 0) + entry
    type_chunk = struct.pack('<HHI', 0x0201, header_size, 8 + len(type_chunk_body)) + type_chunk_body
    pkg_header_size = 288
    name = PKG.encode('utf-16-le').ljust(256, b'\x00')
    type_strings_off = pkg_header_size
    key_strings_off = pkg_header_size + len(type_pool)
    pkg_body = type_pool + key_pool + type_spec + type_chunk
    pkg = struct.pack('<HHII', 0x0200, pkg_header_size, pkg_header_size + len(pkg_body), 0x7F) + name + struct.pack(
        '<IIIII', type_strings_off, 1, key_strings_off, 1, 0) + pkg_body
    content = gpool + pkg
    return struct.pack('<HHII', 0x0002, 12, 12 + len(content), 1) + content


# ---------------- Zip có căn lề ----------------
def write_apk(path, entries):
    """entries: list (name, bytes, stored). Mục không nén được căn lề 4 byte như zipalign."""
    with open(path, 'wb') as fp, zipfile.ZipFile(fp, 'w') as z:
        for name, data, stored in entries:
            zi = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            zi.compress_type = zipfile.ZIP_STORED if stored else zipfile.ZIP_DEFLATED
            zi.external_attr = 0o644 << 16
            if stored:
                offset = fp.tell() + 30 + len(name.encode('utf-8'))
                pad = (4 - offset % 4) % 4
                zi.extra = b'\x00' * pad
            z.writestr(zi, data)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--tools', required=True)
    ap.add_argument('--keystore', required=True)
    ap.add_argument('--storepass', default=os.environ.get('MMC_STOREPASS'), help='hoặc đặt biến môi trường MMC_STOREPASS')
    ap.add_argument('--alias', default='mmc')
    ap.add_argument('--out', default=os.path.join(ROOT, 'dist-android', 'my-money-cafe.apk'))
    a = ap.parse_args()
    android_jar = os.path.join(a.tools, 'android.jar')
    dx_jar = glob.glob(os.path.join(a.tools, 'dalvik-dx-*.jar'))[0]
    apksig_jar = glob.glob(os.path.join(a.tools, 'apksig-*.jar'))[0]
    dist = os.path.join(ROOT, 'dist')
    if not os.path.exists(os.path.join(dist, 'index.html')):
        raise SystemExit('Chưa có dist/. Hãy chạy npm run build trước.')

    tmp = tempfile.mkdtemp(prefix='mmc-apk-')
    try:
        classes = os.path.join(tmp, 'classes')
        os.makedirs(classes)
        srcs = glob.glob(os.path.join(ROOT, 'android', 'src', '**', '*.java'), recursive=True)
        subprocess.check_call(['javac', '-encoding', 'UTF-8', '--release', '8', '-nowarn', '-cp', android_jar, '-d', classes] + srcs)
        dex = os.path.join(tmp, 'classes.dex')
        subprocess.check_call(['java', '-cp', dx_jar, 'com.android.dx.command.Main', '--dex', '--min-sdk-version=' + str(MIN_SDK), '--output=' + dex, classes])

        icon_rel = 'res/mipmap/ic_launcher.png'
        entries = [
            ('AndroidManifest.xml', build_axml(manifest_tree()), False),
            ('resources.arsc', build_arsc(icon_rel), True),
            ('classes.dex', open(dex, 'rb').read(), False),
            (icon_rel, open(os.path.join(ROOT, 'public', 'icon-192.png'), 'rb').read(), True),
        ]
        for f in sorted(glob.glob(os.path.join(dist, '**', '*'), recursive=True)):
            if os.path.isdir(f):
                continue
            rel = os.path.relpath(f, dist).replace(os.sep, '/')
            if rel in ('sw.js', '_headers', '_redirects'):
                continue  # chỉ dùng cho bản web
            entries.append(('assets/www/' + rel, open(f, 'rb').read(), False))
        unsigned = os.path.join(tmp, 'unsigned.apk')
        write_apk(unsigned, entries)

        signer_cls = os.path.join(tmp, 'signer')
        os.makedirs(signer_cls)
        subprocess.check_call(['javac', '-nowarn', '-cp', apksig_jar, '-d', signer_cls, os.path.join(ROOT, 'android', 'SignApk.java')])
        os.makedirs(os.path.dirname(a.out), exist_ok=True)
        subprocess.check_call(['java', '--add-exports', 'java.base/sun.security.x509=ALL-UNNAMED', '--add-exports', 'java.base/sun.security.pkcs=ALL-UNNAMED', '--add-exports', 'java.base/sun.security.util=ALL-UNNAMED', '-cp', signer_cls + os.pathsep + apksig_jar, 'SignApk', a.keystore, '-', a.alias, unsigned, a.out], env={**os.environ, 'MMC_STOREPASS': a.storepass or ''})
        print('APK:', a.out, os.path.getsize(a.out), 'bytes')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()
