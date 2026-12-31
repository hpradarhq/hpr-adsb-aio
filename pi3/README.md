# Skyfeed Pi 3 R10 · USB lab

Bản Linux thử nghiệm dựa trên Skyfeed M1. Dùng Pi 3 với Raspberry Pi OS Lite, build native theo hệ điều hành. Chưa xác nhận trên ARM hoặc USB thật. Gói này không thay thế Skyfeed Tray R9.4. Không chứa các adapter thương mại Windows.

## Chuẩn bị

Cắm anten 1090 MHz vào một RTL-SDR chuyên dùng. Không dùng chung dongle đang chạy dịch vụ khác. Không thay đổi FlightFeeder hoặc thiết bị FR24. Dùng tài khoản thường có quyền USB. Sau khi chép gói vào thư mục home trên Pi, chạy trong thư mục vừa giải nén.

~~~sh
sudo apt-get update
sudo apt-get install -y --no-install-recommends build-essential python3 zlib1g-dev libzstd-dev libusb-1.0-0 rtl-sdr usbutils
lsusb
sh pi.sh build && sh pi.sh selftest && sh pi.sh test 60 > "$HOME/skyfeed-usb.json"
cat "$HOME/skyfeed-usb.json"
~~~

Build dùng 2 job. Khi lỗi xem build/compile.log. Selftest dùng cổng riêng 39005 và 19089 trên loopback và IQ mô phỏng, cần khoảng 40 MiB trống trên /dev/shm. Bài test USB chỉ bắt đầu sau khi selftest thành công. Dòng source USB mới là kết quả RF. PASS đòi có cả bản tin giải mã và khung Beast loại 2 hoặc 3 hoàn chỉnh. Không xác nhận chất lượng thu dài hạn hay ghi nhận cloud. CPU tính theo một core và RSS lấy mẫu của tiến trình Skyfeed, không gồm Python. Số messages lấy từ snapshot JSON nên có thể khác tổng frame TCP.

## Chạy thử liên tục

~~~sh
sh pi.sh run
~~~

Chạy foreground, Ctrl+C để dừng. Không cài daemon, không thay đổi firewall, không blacklist module. Chế độ run chỉ giữ tiến trình C. Hai đầu vào LAN và toàn bộ đầu ra push tắt trong pi.sh. Không gọi trực tiếp build/skyfeed vì M1 có cấu hình LAN mặc định. HMI đọc /aircraft.json, /stations.json và /routes.json. Bản đồ tải tile từ OpenStreetMap qua trình duyệt. Không có vị trí anten mặc định đã xác minh.

Từ máy Windows chạy SSH, thay USER và PI_IP bằng tài khoản và IP của Pi. Cổng cục bộ được chọn khác cổng mặc định của R9.4.

~~~powershell
ssh -N -L 28089:127.0.0.1:18089 -L 31005:127.0.0.1:30005 USER@PI_IP
~~~

Mở http://127.0.0.1:28089/ và dùng 127.0.0.1:31005 làm beast_in nếu cần thử riêng. Không đổi nguồn các tuyến đang gửi cloud. Dừng tunnel bằng Ctrl+C. Không chuyển tiếp dữ liệu mô phỏng.

## Khi lỗi

- Không thấy RTL-SDR hoặc nhiều thiết bị. Kiểm tra lsusb và chỉ cắm một dongle được hỗ trợ.
- Permission denied. Rút cắm lại sau khi cài rtl-sdr, kiểm tra quyền udev và nhóm của tài khoản. Không chạy feeder bằng root.
- Device busy. Kiểm tra dịch vụ đang dùng USB và lsmod. Thư viện có hỗ trợ tách driver kernel khi mở thiết bị. Không tự dừng feeder đang hoạt động.
- Address already in use. Kiểm tra ss -ltn trước khi chạy. Không dừng dịch vụ khác để giành cổng.
- NO_DATA. Kiểm tra anten, đầu nối và thử lại 300 giây. Thiếu frame chưa đủ để kết luận dongle hỏng.

Skyfeed GPL-3.0-or-later. Nguồn build tối thiểu gồm wiedehopf/readsb dev 3.16.23, osmocom/rtl-sdr v2.0.2 và header libusb v1.0.27, liên kết động libusb hệ điều hành. Xem LICENSE, vendor/readsb/COPYING, vendor/rtl/COPYING và vendor/rtl/include/COPYING-libusb.
