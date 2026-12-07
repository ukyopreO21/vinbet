# VinBet

VinBet - công cụ tính giá trị hòm đồ minigame Trùm đấu giá trong tựa game ZZZ phiên bản 3.4.

## Cài đặt

1. Cài đặt môi trường **Node.js** tại [nodejs.org](https://nodejs.org/).
2. Tải mã nguồn & thực thi:
    ```bash
    git clone https://github.com/ukyopreO21/vinbet.git
    cd vinbet
    npm i
    npm run dev
    ```
3. Truy cập `http://localhost:5173` trên trình duyệt.

## Bộ tính toán được sử dụng

Sử dụng **HiGHS** (`highs` WebAssembly) để giải bài toán quy hoạch tuyến tính nguyên hỗn hợp (MILP) trực tiếp trên trình duyệt.

## Lệnh CMD

| Lệnh              | Mô tả                                   |
| :---------------- | :-------------------------------------- |
| `npm run dev`     | Chạy máy chủ dev cục bộ                 |
| `npm run build`   | Build bản production ra thư mục `dist/` |
| `npm run preview` | Xem trước bản build production          |
| `npm run lint`    | Kiểm tra code bằng ESLint               |
