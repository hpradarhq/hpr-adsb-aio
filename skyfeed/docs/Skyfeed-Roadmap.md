# Skyfeed | Kế hoạch R10–R13

31/12/2026 · Mốc mã nguồn [R9.4](https://github.com/hpradarhq/hpr-adsb-aio/commit/8929cb3e127d175786e9c4f2b17491ad6051465b) · Kế hoạch đề xuất, chưa triển khai

**R10 ưu tiên chuyển tiếp Beast tiết kiệm băng thông và đo chất lượng tại HPRadar.** Phát hành lõi độc lập với lịch xác thực FlightAware (FA). Mỗi bản phải chạy được trên Windows x64 khi không có Docker, Python, dongle hoặc tài khoản thương mại.

## Điểm xuất phát

| Hạng mục | Bằng chứng có sẵn | Còn thiếu |
|---|---|---|
| Beast và SBS | Mẫu R9.3 dài 16 giây có 118 và 52 msg/s tại thời điểm đo, hai nguồn đều giải mã | Chạy dài hạn, mất kết nối, thay đổi tải |
| HPRadar | Skyfeed đã ghi 31.468 byte ra socket Beast, hàng đợi bằng 0 | Số khung hợp lệ máy chủ thực nhận và độ trễ |
| AirNav | Xác thực thành công, 99 báo cáo xếp hàng | Cập nhật trạm trên tài khoản |
| FR24 | Relay nội bộ có ACK 16 ms | Xác thực và nhận dữ liệu phía nhà cung cấp |
| ADS-B Exchange | Tuyến tắt, UUID và ping đã có thử nghiệm cục bộ | Kiểm tra với trạm được phép, chỉ khi chủ trạm bật |
| FA | R9.3 bị từ chối. R9.4 đã đối chiếu trường ID với PiAware trong thử nghiệm | Kết quả thực địa R9.4 chưa có |
| Tài nguyên | EXE R9.4 3.655.168 byte. Working set R9.3 tại giây 16 là 43,64 MiB | p95 cùng tải, tách riêng chi phí Docker và trình duyệt |

Trong R9.4, `output.h` chuyển byte theo nguồn và `config.h` lưu nguồn, host, port, UUID. Tuyến Beast hiện hữu chưa thực hiện hai chế độ giảm tải. `core.h` đặt N=8 cho các bảng I/O cục bộ. Một trạm, một input và một máy bay là ba đối tượng riêng.

## Quy tắc phát hành

- Lõi gồm I/O, cấu hình, HMI, bản đồ, JSON, đo sức khỏe và bản Windows. MCP là cầu nối tùy chọn. Tách thay đổi FA khỏi các PR lõi. Tên nhánh đề xuất là `skyfeed/r10-core` và `skyfeed/fa-lab`, cùng xuất phát từ R9.4.
- Kiểm thử lõi dùng dữ liệu tổng hợp hoặc phát lại nội bộ. Chạy kiểm thử adapter giả lập riêng khi mã liên quan thay đổi. Không yêu cầu máy chủ thương mại hoạt động, ID thật hoặc kết quả cloud để phát hành lõi.
- Lỗi đăng nhập, hết hạn key hoặc Docker ngừng chỉ hạ trạng thái adapter liên quan. Lỗi gây treo lõi, rò key, chuyển sai nguồn, mất cấu hình hoặc ảnh hưởng tuyến khác phải được cô lập hoặc hoàn tác trước phát hành.
- Không tự chuyển native sang Docker, tự bật đích, tự đổi ID hay dùng chung ID giữa hai client. Giữ trạng thái chưa biết nếu thiếu bằng chứng. Việc mở rộng FA chỉ tiếp tục khi có dữ liệu mới hoặc thay đổi giao thức được xác minh.

## R10 | Chuyển tiếp Beast và đo băng thông

| Thứ tự | Công việc | Tiêu chí hoàn thành |
|---|---|---|
| R10.0 | Tạo bộ phát lại cố định, bộ thu đối chiếu và báo cáo trước/sau | Chạy với FA tắt, FA bị từ chối giả lập và Docker vắng mặt. Dữ liệu nhận tại đầu thu của tuyến nguyên bản giống từng byte cho cả ba lần chạy |
| R10.1 | Tách bộ đọc khung Beast khỏi bộ giải mã máy bay. Thiết lập theo từng đầu ra. Giữ mặc định chuyển nguyên bản | Khung bị chia giữa các lần đọc, byte 0x1A escape, nhiều khung cùng lần đọc và nối lại đều được kiểm thử. Không ghép phần khung còn dở qua phiên mới |
| R10.2 | Đối chiếu `beast_reduce_out` và `beast_reduce_plus_out` với một commit readsb cố định. Ghi lại tham số, thời gian và dữ liệu kiểm thử | So sánh riêng từng chế độ theo loại bản tin, ICAO, độ mới vị trí và byte. Chỉ dùng tên tương thích khi đối chiếu đạt. Nếu còn sai khác, giữ chế độ thử nghiệm tắt mặc định và phát hành phần đã đạt |
| R10.3 | Cho nhập cấu hình kiểu `ULTRAFEEDER_CONFIG` và `READSB_NET_CONNECTOR` trên HMI. Xem trước trước khi áp dụng | Đọc được hai mẫu đầu bài gồm Beast, SBS, HPRadar và UUID từ biến. Báo rõ dòng không hỗ trợ, biến chưa có hoặc tuyến trùng. Không âm thầm đổi reduce thành raw hay xuất khóa ra file |

- [ ] Đo riêng số khung đầu vào, khung đủ điều kiện, khung bị lọc, lỗi phân tích, mất do hàng đợi, byte payload, byte điều khiển và khung đầu thu giải mã được. Đo theo từng nguồn và từng tuyến.
- [ ] Tính tỷ lệ tiết kiệm bằng 1 − byte payload chế độ giảm / byte payload nguyên bản trên cùng nguồn và cửa sổ thời gian. Nếu mẫu số bằng 0, ghi chưa có dữ liệu. Không dùng chênh lệch RX/TX tức thời để kết luận.
- [ ] Phát song song tới đầu thu thử nghiệm nội bộ. Giữ nguyên luồng FR24, PiAware, AirNav và listener cục bộ. Không dùng dữ liệu SBS để dựng Beast. Không trộn đồng hồ hai anten.
- [ ] Thử một đích đọc chậm, một đích mất mạng và một đích bình thường. Tuyến bình thường phải giữ đúng dữ liệu. Đích chậm có giới hạn bộ nhớ và bộ đếm mất khung.
- [ ] Đưa một trạm do chủ mạng kiểm soát vào thử nghiệm sau khi qua thử cục bộ. Chỉ thay đổi tuyến đã chọn. Hoàn tác bằng chuyển về chế độ nguyên bản.

## R11 | Đo chất lượng dịch vụ và độ bền

- [ ] HMI hiển thị riêng TCP, lần cuối có payload, ACK relay, trạng thái xác thực, bằng chứng nhận từ xa và tuổi bằng chứng. JSON cũ tiếp tục đọc được. MCP đọc cùng dữ liệu đã lọc.
- [ ] HPRadar bổ sung bộ đếm phía thu cho trạm thử. Khi thiếu đối chiếu đáng tin cậy, hiển thị chưa xác minh. Không cộng lưu lượng relay và cloud của cùng luồng thành hai lần dữ liệu hữu ích.
- [ ] Thử mất LAN, DNS, nguồn im lặng, Docker tắt, thay cấu hình và khởi động lại. Đo thời gian phục hồi từng tuyến. Chạy 24 giờ ở tải bình thường với mục tiêu 0 tràn, 0 treo và giữ nguyên cấu hình.
- [ ] So R9.4 và bản mới trên cùng máy, cùng replay 30 phút, lấy mẫu mỗi giây. Báo CPU trung bình một lõi, working set p50/p95, lưu lượng, số máy bay có vị trí và p95 tuổi vị trí. Mục tiêu từ checklist R8 là EXE dưới 5 MiB và working set p95 dưới 40 MiB. Nếu vượt, đo riêng bảng máy bay, bộ đệm và HMI trước khi tối ưu.
- [ ] Đo hai cấu hình độc lập, lõi thuần và lõi kèm adapter. Chỉ công bố so sánh với Ultrafeeder hoặc adsb.im khi dùng cùng đầu vào, dịch vụ, thời gian và phạm vi đo.

## R12 | Feeder Info và quản lý 7–8 trạm

- [ ] Hồ sơ trạm gồm ID ổn định, bí danh, quyền quản lý, loại đầu thu, anten, cao độ và hệ quy chiếu, tọa độ, nguồn dữ liệu, thời điểm xác nhận và tuyến được phép chia sẻ.
- [ ] Hải Phòng chỉ dùng làm tâm bản đồ mặc định. Để trống tọa độ anten chưa xác minh. Hiển thị máy bay, vùng phủ và thời gian mất tín hiệu theo từng nguồn.
- [ ] Bảng vận hành cho 7–8 trạm quản lý trực tiếp. Đưa từng đợt 1 → 2 → toàn bộ sau khi chạy ổn định và thử hoàn tác. Mỗi trạm tự tiếp tục chuyển tiếp khi mất bảng giám sát trung tâm.
- [ ] Khoảng 3.000 trạm thụ động thuộc phía máy chủ. Chỉ quan sát theo dữ liệu sẵn có. Không cấp lệnh điều khiển, suy diễn danh tính hoặc mở 3.000 kết nối trong ứng dụng tray.

## R13 | HPR-FEED-001 và mở rộng nền tảng

- [ ] Viết bản dự thảo tiếp theo của HPR-FEED-001 từ kết quả R10–R12. Định nghĩa định danh, thời gian, nguồn gốc, quyền chia sẻ, mức xác nhận, phiên bản schema và hành vi khi có lỗi. Đây là đặc tả nội bộ.
- [ ] Xuất schema JSON, mẫu dữ liệu đã ẩn danh và bộ kiểm thử tương thích. Phân loại từng đích theo kết nối trực tiếp, adapter native hoặc client bên ngoài. Chỉ đánh dấu đã xác minh khi có ngày và bằng chứng.
- [ ] Thử Linux headless và container nhẹ trên x86-64/ARM64. Tách dongle RTL-SDR thành tùy chọn. Đo riêng CPU, RAM và mất mẫu trước khi quyết định tích hợp sâu.
- [ ] MLAT có luồng thử riêng sau khi xác nhận tọa độ, nguồn thời gian và dữ liệu nguyên bản từng anten. Không dùng đầu ra giảm tải làm nguồn MLAT mặc định.

## Phiếu nghiệm thu từng bản

Ghi commit, cấu hình đã che khóa, phiên bản readsb, mã nhận diện bộ replay, thời lượng, kết quả từng tuyến, số liệu tài nguyên, sự cố và kết quả hoàn tác. Mỗi mục nhận một trạng thái đạt, không đạt hoặc chưa đo. Phiếu FA và các nhà cung cấp bên ngoài được lưu riêng. Không đưa UUID, sharing key hoặc phản hồi đăng nhập riêng tư vào biên bản công khai.
