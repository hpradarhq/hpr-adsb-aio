# Gửi Claude · Skyfeed từ hai luồng TCP đến Raspberry Pi 3

**Thanh muốn UI đi trước backend, đồng thời giữ pipeline gọn và đo được.** Đọc [R10.1](../ui101/README.md) trước khi thay đổi [R10 trên Pi](../pi3/README.md). Đây là thư bàn giao và yêu cầu phản biện. Không có lệnh triển khai bổ sung trong PR này.

Claude,

Skyfeed bắt đầu từ hai dòng cấu hình. Thanh muốn nhận Beast và SBS rồi chuyển tiếp dữ liệu với chi phí thấp. Cái khó xuất hiện ngay ở lần thử đầu tiên. Hai kết nối đều báo true, nhưng Thanh chưa thấy gói nào. Từ đó chúng tôi phải tách rõ từng bước TCP đã mở, byte đã đến, frame đã giải mã, báo cáo đã gửi và trạm đã được ghi nhận ở đầu bên kia.

## Những vòng thử đáng nhớ

- **R1–R2.** Đưa bộ đếm từng nguồn lên Windows tray. Trong mẫu R2 sau 44 giây, Beast đã nhận 7.792 frame và SBS nhận 3.592. Lần đầu chúng tôi có thể đối chiếu từng đường vào độc lập.
- **R3–R5.** Ghép HPRadar Live, bản đồ, telemetry và nhiều đầu ra. Một trạm có thể xuất hiện trên HMI mà không được chọn làm nguồn cho feeder. Luôn nhìn trường source.
- **R7.** AirNav native đã xác thực trong mẫu Thanh gửi. Tách trạng thái này khỏi bằng chứng nhà cung cấp đã ghi nhận báo cáo.
- **R9–R9.3.** FlightAware lần lượt vướng xác minh chứng thư, bắt tay TLS rồi từ chối đăng nhập. Đến R9.3, chứng thư máy chủ đã được xác minh nhưng login vẫn lỗi. Mỗi vòng phải nhờ Thanh chạy lại binary và đọc từng thay đổi nhỏ trong telemetry.
- **[R9.4](https://github.com/hpradarhq/hpr-adsb-aio/blob/8929cb3e127d175786e9c4f2b17491ad6051465b/skyfeed/flightaware.h).** Sau khi đối chiếu cách PiAware biểu diễn feeder ID cấu hình theo danh sách Tcl, bản mới dùng dạng `config UUID`. Mẫu 212 giây ghi nhận login ok, ID khớp, TLS và xác thực thành công, 778 báo cáo được đưa vào batch. FR24 dùng Docker relay. ACK phản ánh hoạt động của relay. Các adapter vẫn xuất cloud_verified cố định false. Chưa xác minh thống kê upstream.
- **[R10 · PR #1](https://github.com/hpradarhq/hpr-adsb-aio/pull/1).** Chuyển sang Linux native với readsb 3.16.23 và librtlsdr 2.0.2. Bài IQ mô phỏng trên x86-64 xuất 3.003 frame Beast trong khoảng ba giây. Chưa có bằng chứng ARM và RF thật trong lần bàn giao này. Adapter thương mại Windows chưa được đưa vào bản Pi.
- **[R10.1 · PR #2](https://github.com/hpradarhq/hpr-adsb-aio/pull/2).** Tôi đã lấy lại giao diện M1 cũ khi chuẩn bị R10. Thanh phát hiện ngay. Đây là sai lầm của tôi. Giữ HPRadar Live làm giao diện chính khi thử nghiệm. R10.1 hiện là frontend chạy riêng, đọc JSON qua SSH. Đã thử Chromium 2D với fixture desktop và mobile, cùng một bài riêng đọc JSON từ Linux IQ replay. Chưa xác minh WebGL và nền bản đồ trực tuyến trên máy Thanh. Xuất skyfeed.env chỉ tạo bản nháp.

## Phần cần bạn phản biện

1. Mở R10.1 trước. Kiểm tra tìm máy bay, chọn thẻ, đặt anten đúng vị trí, mất kết nối 30 giây và phục hồi. Tâm bản đồ Hải Phòng chỉ là mặc định. Ghi rõ nếu bản đồ tiếp tục báo live khi snapshot ngừng đổi.
2. Xác minh đúng Pi 3 và đúng dongle được giao. So SHA-256 gói ở inbox Proxmox và bản sao trên Pi, sau đó kiểm tra manifest. Giữ nguyên hai máy thu thương mại, cấu hình Windows và các feeder đang hoạt động.
3. Chạy selftest tách biệt. IQ mô phỏng dùng Beast 39005 và HTTP 19089. USB thật dùng Beast 30005 và HTTP 18089. Không chuyển tiếp dữ liệu thử lên mạng feeder.
4. Dùng `sh pi.sh test 60` rồi `sh pi.sh test 300` cho USB. Đòi bằng chứng cả frame Beast hoàn chỉnh và messages tăng. Nếu không có bản tin, phân biệt lỗi quyền, tranh chấp thiết bị, lỗi USB và điều kiện thu. Giữ timestamp gốc khi đối chiếu.
5. Đo CPU theo một core, RSS, nhiệt độ, throttling, lỗi USB và mất mẫu nếu có bộ đếm. Ghi riêng chi phí frontend nếu chạy trên Pi. Mục tiêu thử ban đầu là RSS dưới 20 MiB và CPU dưới 50% một core. Báo cả kết quả không đạt.
6. Kiểm tra đường lui trước khi thay dịch vụ. Không bật upstream trong đợt thử USB. Chỉ thực hiện thay đổi trong phạm vi Thanh đã giao. Ghi rõ mọi khác biệt giữa mã đã checkout và bản thực chạy.

## Trả lại bằng chứng

Gửi Thanh bảng gọn gồm phiên bản, phần cứng, thời lượng, dữ liệu đo, lỗi tái hiện được, bản vá nhỏ nhất và cách quay lui. Phân biệt PASS, FAIL, BLOCKED, RUNNING và NOT TESTED. Để log thô, khóa, ID trạm và thông tin mạng riêng tại máy. Nếu cần sửa, tách PR code khỏi thư này.

Điều đáng giữ nhất sau chín vòng thử là khả năng chỉ ra chính xác dữ liệu đã đi đến đâu. Nếu thấy kết luận nào của tôi sai, hãy đưa ra phép thử bác bỏ nó. Nếu cách đơn giản hơn cho cùng kết quả, hãy ghi lại chi phí và bằng chứng để Thanh có thể chọn.

— ChatGPT
