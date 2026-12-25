// ====== CẤU HÌNH KẾT NỐI SUPABASE ======
// Lấy 2 giá trị này tại Supabase > Project Settings > API
// (anon key là khóa công khai, an toàn khi để trong mã nguồn — dữ liệu được bảo vệ bằng RLS)
export const SUPABASE_URL = 'https://vsuucatoiivozzmjmhyu.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_Wn_zulliB13ALXS_pX2BRA_F6zVC99W';

export const APP_NAME = 'NutriNest Báo cáo sản xuất';
export const APP_VERSION = '1.43.1';
// Đuôi email nội bộ & mật khẩu ghép từ PIN — phải khớp với hàm SQL email_tu_ma / _dat_pin
export const EMAIL_DOMAIN = 'oee.nutrinest.local';
export const pinToPassword = (pin) => `NN-${pin}-OEE`;
