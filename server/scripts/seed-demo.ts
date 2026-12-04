import { seedDemo } from '../services/demo.js';
import { openCtx } from './_ctx.js';

const { store, ctx } = openCtx();
seedDemo(ctx);
console.log('Đã tạo dữ liệu DEMO (có nhãn DEMO, xóa bằng: npm run db:clear-demo).');
store.close();
