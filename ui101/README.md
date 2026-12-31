# Skyfeed R10.1 · HPRadar Live
Giữ nguyên R10 trên Pi. Chạy từ máy Windows có Python 3.9+ và SSH. Giải nén toàn bộ gói trước khi chạy. Mở hai cửa sổ PowerShell, thay USER và PI_IP bằng tài khoản và địa chỉ Pi.

    ssh -N -L 28089:127.0.0.1:18089 USER@PI_IP

Trong cửa sổ thứ hai, từ thư mục R101 chạy

    python ui101/serve.py

Mở http://127.0.0.1:28101/ trên máy đó. Nếu tunnel 28089 đã chạy thì dùng lại. Có thể chạy python3 ui101/serve.py --upstream 18089 trên Pi và chuyển tiếp 28101 qua SSH thay thế. Dừng bằng Ctrl+C. Không ghi vào Pi. Không thay thế dịch vụ.

Console mở thống kê, máy bay, vị trí anten lưu trong trình duyệt và xuất cấu hình skyfeed.env một nguồn, một listener loopback. Tệp xuất để kiểm tra bằng build/skyfeed --check trong môi trường sạch, chưa tự áp dụng. pi.sh run đặt lại môi trường. HMI không có số CPU, RSS, ACK cloud hoặc số liệu RF khi API R10 chưa cung cấp. Trạng thái đo theo chênh lệch bộ đếm messages. Hải Phòng là tâm bản đồ mặc định.

Nguồn HPRadar Live nằm tại ../skyfeed/live, xem CREDITS.md và GPL.txt. Dùng OpenFreeMap ở chế độ WebGL và OSM khi chạy bản đồ 2D. Cần Internet cho nền bản đồ. Không dùng preview giả làm dữ liệu live.
