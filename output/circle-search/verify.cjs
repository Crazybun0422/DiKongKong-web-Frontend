const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const base='http://127.0.0.1:5193';
(async()=>{const browser=await chromium.launch({headless:true});try{
 for(const width of [1280,390]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
  await context.addInitScript(()=>localStorage.setItem('dikongkong_token','isolated-search-fixture'));
  const calls=[],exports=[],errors=[];
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin!==base)return route.abort();if(!u.pathname.startsWith('/api/'))return route.continue();
   let data={content:[],records:[],items:[],totalElements:0,page:0,size:10};
   if(u.pathname.includes('/auth/profile'))data={username:'搜索测试管理员'};
   if(u.pathname==='/api/admin/low-altitude-circles'){
    calls.push(Object.fromEntries(u.searchParams));
    const keyword=u.searchParams.get('keyword')||'';
    data={content:[{id:'match-1',name:keyword?`${keyword}飞友群`:'长沙飞友群',ownerFeatureCode:'JTHYVR',summary:'欢迎交流',category:'REGIONAL_PILOTS',status:'APPROVED',listed:true,entryMode:'FREE'}],page:Number(u.searchParams.get('page')||0),size:Number(u.searchParams.get('size')||10),totalElements:47,totalPages:5};
   }
   if(u.pathname==='/api/admin/low-altitude-circles/batch/export/jobs'){
    exports.push(req.postDataJSON());return route.fulfill({status:400,json:{success:false,message:'fixture: export payload captured'}});
   }
   return route.fulfill({json:{success:true,data}});
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/admin/airspace');await page.getByRole('tab',{name:'低空有圈',exact:true}).click();
  const input=page.getByPlaceholder('搜索社群名称、介绍、地区或低空号');await input.waitFor();
  await input.fill(' 长沙 ');
  await Promise.all([page.waitForResponse(r=>r.url().includes('/admin/low-altitude-circles?')&&new URL(r.url()).searchParams.get('keyword')==='长沙'),input.press('Enter')]);
  assert.equal(calls.at(-1).page,'0');await page.getByText('长沙飞友群',{exact:true}).waitFor();
  await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/low-altitude-circles'&&new URL(r.url()).searchParams.get('page')==='1'),page.locator('.ant-pagination-item-2').click()]);
  assert.equal(calls.at(-1).keyword,'长沙');
  await input.fill('jthyvr');await input.press('Enter');await page.getByText('jthyvr飞友群',{exact:true}).waitFor();
  assert.equal(calls.at(-1).page,'0');
  await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/low-altitude-circles'&&new URL(r.url()).searchParams.get('status')==='APPROVED'),page.getByRole('tab',{name:'已通过',exact:true}).click()]);
  assert.equal(calls.at(-1).keyword,'jthyvr');
  await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/low-altitude-circles'&&new URL(r.url()).searchParams.get('size')==='47'),page.getByRole('button',{name:'全选当前筛选',exact:true}).click()]);
  assert.equal(calls.at(-1).keyword,'jthyvr');assert.equal(calls.at(-1).status,'APPROVED');
  await Promise.all([page.waitForResponse(r=>r.url().endsWith('/batch/export/jobs')),page.getByRole('button',{name:'导出当前筛选',exact:true}).click()]);
  assert.equal(exports.at(-1).keyword,'jthyvr');assert.equal(exports.at(-1).status,'APPROVED');assert(exports.at(-1).all);
  await page.locator('.circle-search .ant-input-clear-icon').click();await page.getByText('长沙飞友群',{exact:true}).waitFor();
  assert.equal(calls.at(-1).keyword,undefined);assert.equal(calls.at(-1).page,'0');assert.equal(calls.at(-1).status,'APPROVED');
  const box=await input.boundingBox();assert(box.x>=0&&box.x+box.width<=width);
  await page.screenshot({path:path.join(__dirname,`circle-search-${width}.png`),fullPage:true});
  assert.deepEqual(errors,[]);await context.close();console.log(`PASS ${width}px: server search, pagination, status, clear, select-all and filtered export`);
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
