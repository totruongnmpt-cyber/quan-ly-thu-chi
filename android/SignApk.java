import com.android.apksig.ApkSigner;
import java.io.File;
import java.io.FileInputStream;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.Collections;

/** Ký APK (v2) bằng thư viện apksig. Tham số: keystore _ alias in out; mật khẩu qua biến môi trường MMC_STOREPASS */
public class SignApk {
    public static void main(String[] a) throws Exception {
        KeyStore ks = KeyStore.getInstance("PKCS12");
        try (FileInputStream in = new FileInputStream(a[0])) { ks.load(in, System.getenv("MMC_STOREPASS").toCharArray()); }
        PrivateKey key = (PrivateKey) ks.getKey(a[2], System.getenv("MMC_STOREPASS").toCharArray());
        X509Certificate cert = (X509Certificate) ks.getCertificate(a[2]);
        ApkSigner.SignerConfig sc = new ApkSigner.SignerConfig.Builder("MMC", key, Collections.singletonList(cert)).build();
        new ApkSigner.Builder(Collections.singletonList(sc))
            .setInputApk(new File(a[3])).setOutputApk(new File(a[4]))
            .setV1SigningEnabled(false).setV2SigningEnabled(true) // minSdk 24 = Android 7+, chỉ cần chữ ký v2
            .setMinSdkVersion(24)
            .build().sign();
        System.out.println("signed " + a[4]);
    }
}
