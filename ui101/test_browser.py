from playwright.sync_api import sync_playwright
import subprocess,time, json
p=subprocess.Popen(['python3',str(__import__('pathlib').Path(__file__).with_name('serve.py'))])
try:
 with sync_playwright() as w:
  b=w.chromium.launch(args=['--disable-webgl'])
  for width,height in [(1440,900),(390,844)]:
   t=b.new_page(viewport={'width':width,'height':height})
   t.on("pageerror",lambda e:print('ERROR',e))
   t.route('https://**',lambda r:r.abort())
   t.route('**/aircraft.json',lambda r:r.fulfill(json={'now':time.time(),'messages':int(time.time()*12)%100000,'aircraft':[{'hex':'888abc','flight':'TEST01','lat':20.87,'lon':106.68,'t':'A320','seen':0}]}))
   t.route('**/routes.json',lambda r:r.fulfill(json={'routes':[],'listeners':[{'protocol':'beast_out','port':30005}]}))
   t.route('**/stations.json',lambda r:r.fulfill(json=[{'id':'USB-RTL','protocol':'RTL-SDR'}]))
   t.goto('http://127.0.0.1:28101/');t.wait_for_timeout(2500)
   print(t.locator('body').inner_text()[:260]);assert t.locator('#map svg').count()
   t.locator('#sf').click(timeout=2000)
   fr=t.frame_locator('#sfpanel')
   fr.locator('nav button').last.click(timeout=2000)
   print(fr.locator('#draft').inner_text())
   fr.locator('#input').select_option('sbs_in');fr.locator('#host').fill('localhost:30003')
   assert 'sbs_out' in fr.locator('#draft').inner_text()
   assert fr.locator('#station').input_value()=='USB-RTL'
   fr.locator('nav button').first.click();fr.locator('#recent button').first.click(timeout=2500)
   print(t.locator('#card').inner_text())
  b.close()
finally:p.terminate();p.wait()
