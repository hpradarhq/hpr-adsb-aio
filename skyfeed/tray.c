// SPDX-License-Identifier: GPL-3.0-or-later
#define WINDOWS 1
#include "api.h"
#define SOL_SOCKET 65535
#define SO_ERROR 0x1007
static u64 ticks(void){return GetTickCount64();}
static double utc(void){u64 v;GetSystemTimeAsFileTime(&v);return (double)(v-116444736000000000ULL)/10000000.0;}
#include "network.h"
static u8 wsa[1024];
static u16 url[128],ini[32768];
static W volatile title=u"Skyfeed Tray R9.4";
static const u16 winclass[]=u"HPRadar.Skyfeed.Test64";
static NID ni;
static u32 taskbar;
static int added;
static void wide(u16 *dest,const char*s,int max){
 int i=0;for(;s[i]&&i<max-1;i++)dest[i]=(u8)s[i];dest[i]=0;
}
static void openUI(void){
 if((I)ShellExecuteW(NULL,u"open",url,NULL,NULL,1)<=32)MessageBoxW(NULL,url,title,0x40);
}
static void tip(void){
 char buf[128];
 if(paused)sprintf(buf,"Skyfeed R9.4 | Paused | localhost:%d",httpPort);
 else sprintf(buf,"Skyfeed R9.4 | %d/%d LAN | %d aircraft | localhost:%d",connected,enabled,active,httpPort);
 wide(ni.tip,buf,128);
 if(added&&!Shell_NotifyIconW(1,&ni))added=0;
 if(!added)added=Shell_NotifyIconW(0,&ni);
}
static void menu(H h){
 PT pt;GetCursorPos(&pt);
 H m=CreatePopupMenu();
 AppendMenuW(m,0,1,u"Mở Skyfeed");
 AppendMenuW(m,0,2,paused?u"Tiếp tục nhận":u"Tạm dừng nhận");
 AppendMenuW(m,0,3,u"Kết nối lại");
 int startup=autoRun(-1);
 AppendMenuW(m,startup==1?8:0,6,startup==2?u"Đăng nhập · Gỡ liên kết cũ":u"Chạy khi đăng nhập Windows");
 AppendMenuW(m,0,7,u"Mở Docker Desktop");
 AppendMenuW(m,0,4,u"Thông tin");
 AppendMenuW(m,0x800,0,NULL);
 AppendMenuW(m,0,5,u"Thoát Skyfeed");
 SetForegroundWindow(h);
 int cmd=TrackPopupMenu(m,0x102,pt.x,pt.y,0,h,NULL);
 DestroyMenu(m);PostMessageW(h,0,0,0);
 if(cmd==1)openUI();
 if(cmd==7){
   if((I)ShellExecuteW(h,u"open",u"C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe",NULL,NULL,1)<=32)
     MessageBoxW(h,u"Không mở được Docker Desktop tại đường dẫn mặc định. Mở Docker Desktop từ Start và chọn Linux containers.",title,0x30);
 }
 if(cmd==2||cmd==3){paused=cmd==3?0:!paused;resetRequest=1;tip();}
 if(cmd==6&&autoRun(startup==1||startup==2?0:1)<0)MessageBoxW(h,u"Không thể cập nhật mục khởi động. Kiểm tra quyền và độ dài đường dẫn.",title,0x10);
 if(cmd==4)MessageBoxW(h,u"Skyfeed Tray R9.4 · Windows x64\n\nĐọc Beast và SBS trong LAN. Xem địa chỉ và cổng chuyển tiếp trong dashboard. Bật từng đầu ra trong Cấu hình. AirNav và FlightAware native chạy trong EXE. FR24 và PiAware cần Docker Desktop.\n\nNhấp đúp biểu tượng để mở lại dashboard.",title,0x40);
 if(cmd==5)DestroyWindow(h);
}
static I proc(H h,u32 msg,S wp,I lp){
 if(taskbar&&msg==taskbar){added=0;tip();return 0;}
 switch(msg){
  case 0x8001:
   if(lp==0x205||lp==0x7b)menu(h);
   if(lp==0x203)openUI();
   return 0;
  case 0x8002:openUI();return 0;
  case 0x113:tip();return 0;
  case 0x10:DestroyWindow(h);return 0;
  case 2:finished=1;Shell_NotifyIconW(2,&ni);PostQuitMessage(0);return 0;
 }
 return DefWindowProcW(h,msg,wp,lp);
}
static u32 worker(void *unused){
 (void)unused;while(!finished){tick();Sleep(12);}shutdownRelays();return 0;
}
static void error(W message){MessageBoxW(NULL,message,title,0x10);ExitProcess(1);}
static int setting(W field,W def,char *dst){
 u16 tmp[64];
 u32 n=GetPrivateProfileStringW(u"Skyfeed",field,def,tmp,64,ini);
 if(n>30)error(u"Giá trị trong Skyfeed.ini quá dài.");
 for(u32 i=0;i<n;i++){
  if((tmp[i]<'0'||tmp[i]>'9')&&!(dst&&tmp[i]=='.'))error(u"Kiểm tra IPv4 và cổng trong Skyfeed.ini.");
 }
 if(dst){for(u32 i=0;i<=n;i++)dst[i]=(char)tmp[i];u32 ip;
   if(inet_pton(2,dst,&ip)!=1)error(u"Địa chỉ IPv4 không hợp lệ.");
   return 1;}
 if(n==0||n>5)error(u"Cổng không hợp lệ.");
 int v=0;for(u32 i=0;i<n;i++)v=v*10+tmp[i]-'0';
 if(v>65535)error(u"Cổng không hợp lệ.");
 return v;
}
void start(void){
 H prev=FindWindowW(winclass,NULL);
 if(prev){PostMessageW(prev,0x8002,0,0);
    MessageBoxW(NULL,u"Skyfeed đang chạy. Nếu dashboard chưa hiện R9.4, nhấp phải biểu tượng cũ, chọn Thoát Skyfeed rồi mở lại bản R9.4.",title,0x40);ExitProcess(0);}
 if(WSAStartup(0x202,wsa))error(u"Không khởi động được Winsock.");
 u32 n=GetModuleFileNameW(NULL,ini,32768);
 if(!n||n>32750)error(u"Đường dẫn quá dài.");
 while(n&&ini[n-1]!='\\')n--;
 memcpy(ini+n,u"Skyfeed.ini",sizeof(u"Skyfeed.ini"));
 if(!systemPaths())error(u"Không đọc được LOCALAPPDATA.");
 defaults();
 setting(u"BeastIP",u"192.0.2.1",cfg.rx[0].host);
 setting(u"SbsIP",u"192.0.2.2",cfg.rx[1].host);
 cfg.rx[0].port=setting(u"BeastPort",u"30005",NULL);
 cfg.rx[1].port=setting(u"SbsPort",u"30003",NULL);
 cfg.rx[0].relay=setting(u"LocalBeast",u"30005",NULL);
 cfg.rx[1].relay=setting(u"LocalSbs",u"30003",NULL);
 for(int i=0;i<2;i++)if(!cfg.rx[i].port){cfg.rx[i].on=0;cfg.rx[i].port=i?30003:30005;}
 int result=setup();
 if(result<0)error(u"Không đọc được cấu hình. Kiểm tra %LOCALAPPDATA%\\Skyfeed-Tray-R9.dat");
 if(!result)error(u"Không thể mở dashboard trên cổng 18089 đến 18098.");
 char address[100];sprintf(address,"http://127.0.0.1:%d/",httpPort);wide(url,address,128);
 H inst=GetModuleHandleW(NULL);
 WC wc={0};wc.fun=proc;wc.inst=inst;wc.name=winclass;
 wc.icon=LoadIconW(inst,(W)1);if(!wc.icon)wc.icon=LoadIconW(NULL,(W)32512);
 if(!RegisterClassW(&wc))error(u"Không thể đăng ký cửa sổ Skyfeed.");
 H h=CreateWindowExW(0,winclass,title,0,0,0,0,0,NULL,NULL,inst,NULL);
 if(!h)error(u"Không thể tạo cửa sổ Skyfeed.");
 taskbar=RegisterWindowMessageW(u"TaskbarCreated");
 ni.size=sizeof(ni);ni.wnd=h;ni.id=1;ni.flags=7;ni.callback=0x8001;ni.icon=wc.icon;
 tip();
 if(!added)error(u"Không thể thêm biểu tượng vào khay hệ thống.");
 SetTimer(h,1,2500,NULL);
 H thread=CreateThread(NULL,0,worker,NULL,0,NULL);
 if(!thread){Shell_NotifyIconW(2,&ni);error(u"Không thể khởi động luồng mạng.");}
 openUI();
 MSG msg;
 while(GetMessageW(&msg,NULL,0,0)>0){TranslateMessage(&msg);DispatchMessageW(&msg);}
 finished=1;WaitForSingleObject(thread,0xffffffff);CloseHandle(thread);ExitProcess(0);
}
