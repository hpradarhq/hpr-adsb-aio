# Skyfeed | Kế hoạch thử phần cứng

31/12/2026 · Bổ sung cho R10–R13 · Chưa nghiệm thu trên thiết bị thật

**Thử RTL-SDR từ R10 trên Raspberry Pi 4.** Dùng readsb làm bộ thu USB độc lập, đưa Beast qua LAN tới Skyfeed Windows trên PC x86-64. Phép thử này không cần chờ bản Skyfeed Linux của R13, tài khoản FlightAware hay Docker. Giữ hai nguồn đang hoạt động và dùng IN 3 cho trạm thử. Mọi đích Internet của nguồn thử mặc định tắt.

## Phân vai đề xuất

| Thiết bị | Vai trò đầu tiên | Kiểm chứng tiếp |
|---|---|---|
| PC x86 | Nếu Windows x64, chạy R9.4, HMI, bản đồ và đo TX. Nếu Linux x86-64, dùng làm đầu thu đối chiếu | Phát lại tải chuẩn, thử mất từng nguồn. Xác minh hệ điều hành trước khi chọn binary |
| Raspberry Pi 4 | Trạm chuẩn Linux, RTL-SDR và Ethernet | Lấy mốc CPU, RAM, tốc độ khung, nhiệt độ, USB reset và tuổi vị trí |
| Raspberry Pi 3 | Trạm gọn chạy cùng cấu hình Pi 4 | Chạy 24 giờ, so độ ổn định và công suất đo tại ổ cắm |
| Raspberry Pi 5 | Máy tạo tải, thử nhiều nguồn hoặc nhiều dongle nếu có | Đo giới hạn tải và tách chi phí từng dịch vụ |
| Raspberry Pi Zero W đời đầu | Mốc thấp nhất. Thử chuyển tiếp qua Wi-Fi trước, sau đó thu USB bằng OTG | Bản ARMv6 riêng. Đo tải USB và Wi-Fi đồng thời, tắt giao diện đồ họa. Nếu là Zero 2 W thì phân loại lại |
| Orange Pi Zero | Nếu đúng bản H2+, thử trạm Ethernet tối giản | Xác minh model, RAM, hệ điều hành và tính ổn định nguồn USB |
| Orange Pi Plus 2E | Nếu đúng bản H3, trạm đối chứng ARMv7 + Ethernet | So cùng tải với Pi 3, kiểm tra trình điều khiển và khởi động lại |
| C1 | Chưa xác định hãng và model | Giữ riêng. Chưa gán image, kiến trúc hoặc vai trò |
| USB dongle / RTL-SDR | Kiểm kê theo từng thiết bị vật lý, tránh đếm trùng | Phân biệt bộ thu IQ, bộ thu xuất Beast trực tiếp và USB khác. Xác minh khả năng thu 1090 MHz, anten và đầu nối |

## Thứ tự thực hiện

1. **Kiểm kê Linux.** Chạy `sh skyfeed-inventory.sh` trên từng bo đã có hệ điều hành. Gán bí danh thủ công. Công cụ đọc model nếu có, kiến trúc kernel, số bit userland, RAM, mã VID/PID và công cụ trong PATH. Không mở SDR hay lấy serial. VID/PID chỉ là đầu mối nhận diện. Chưa có USB trong danh sách không đủ để kết luận phần cứng hỏng.
2. **R10 · Thử thu.** Chọn Pi 4, nguồn ổn định, anten 1090 MHz và một dongle đã xác minh. Một tiến trình giữ USB. Dùng readsb có hỗ trợ RTL-SDR. Bản build phục vụ kiểm thử mạng trong workspace hiện không có tùy chọn RTL-SDR. Kiểm tra bằng `readsb --help` trước khi dùng. Không chạy rtl_test song song với bộ thu.
3. **Kết nối.** Đặt đầu ra Beast TCP trên địa chỉ LAN của Pi, cổng 30005 nếu chưa dùng. Chỉ cho PC thử kết nối. Trên Skyfeed chọn IN 3, Beast, IP của Pi và cổng đó. Tắt listener bổ sung hoặc dùng cổng khác 30005 trên PC. Không chuyển tiếp ra Internet. Kiểm tra RX, số khung, số giải mã và tuổi gói riêng IN 3. Không dùng tổng số máy bay trên bản đồ để kết luận trạm mới hoạt động.
4. **R10–R11 · Đối chiếu.** Phát lại cùng bộ Beast cho từng thuật toán giảm tải. Thử thu vô tuyến riêng, lần lượt chuyển cùng dongle, cáp, anten và gain qua từng bo. Ghi thời gian và điều kiện thu. Lưu lượng máy bay thay đổi giữa các ca nên số máy bay thực địa không dùng để xếp hạng CPU.
5. **R12 · Thử nhóm.** Mở rộng 1 → 2 → 7–8 trạm kiểm soát sau khi đạt nghiệm thu. Mỗi anten giữ ID nguồn và tọa độ xác minh riêng. Không áp cấu hình đến mạng thụ động.
6. **R13 · Bản native.** Ưu tiên Linux ARM64 và x86-64, tiếp theo ARMv7 hard-float. Thử ARMv6 riêng nếu Zero W đạt tải. Chọn theo userland và ABI đã kiểm tra. Chưa cam kết một binary cho mọi bo. Đánh giá tích hợp trực tiếp librtlsdr sau khi có số liệu của cấu hình tách tiến trình.

## Phiếu đo mỗi bo

| Hạng mục | Ghi nhận |
|---|---|
| Nhận diện | Bí danh, model, RAM, kernel, userland, bản decoder, VID/PID, nguồn cấp |
| Điều kiện | Anten, cáp, gain, Ethernet/Wi-Fi, thời gian, phiên bản, loại tải |
| 30 phút, lấy mẫu 1 giây | CPU trung bình một lõi, RSS p95 của từng tiến trình Linux, working set p95 Windows, nhiệt độ, W nếu có đồng hồ |
| Dữ liệu | Khung/s, vị trí hợp lệ/phút, tuổi gói p95, kbit/s, tràn hàng đợi, mẫu IQ mất nếu đo được |
| 24 giờ | USB reset bất thường, mất LAN, phục hồi sau reboot, thời gian nối lại, ảnh hưởng hai tuyến cũ |
| Đạt đề xuất | 0 treo, 0 tràn ở tải thường, 0 USB reset bất thường, tự nối lại sau khi nguồn hoạt động, không đổi cấu hình tuyến cũ |

Đo riêng tài nguyên của decoder, Skyfeed và container. Mục tiêu 40 MiB của tray Windows không dùng làm giới hạn tổng RAM của trạm thu. Nếu thiếu phép đo, ghi chưa đo. Hoàn tác bằng cách tắt IN 3 và dừng riêng bộ thu thử.

## Tài liệu đối chiếu

- [Raspberry Pi và kiến trúc hệ điều hành](https://www.raspberrypi.com/news/raspberry-pi-os-64-bit/) · [Zero W](https://www.raspberrypi.com/products/raspberry-pi-zero-w/)
- [Orange Pi Zero H2+](https://linux-sunxi.org/File:Orange-Pi-Zero-Schanetics-v1_11.pdf) · [Orange Pi Plus 2E](https://linux-sunxi.org/Xunlong_Orange_Pi_Plus_2E)
- [readsb](https://github.com/wiedehopf/readsb) · [Skyfeed R9.4](https://github.com/hpradarhq/hpr-adsb-aio/tree/8929cb3e127d175786e9c4f2b17491ad6051465b/skyfeed)
