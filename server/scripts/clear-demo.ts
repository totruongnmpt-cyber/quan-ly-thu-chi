import { clearDemo } from '../services/demo.js';
import { openCtx } from './_ctx.js';

const { store, ctx } = openCtx();
const r = clearDemo(ctx);
console.log(`Đã xóa dữ liệu DEMO: ${r.accounts} tài khoản, ${r.transactions} giao dịch.`);
store.close();
