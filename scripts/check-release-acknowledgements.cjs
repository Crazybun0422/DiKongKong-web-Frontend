const fs=require('fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch();fs.mkdirSync('build/release-acknowledgements',{recursive:true});
 try{for(const width of [1440,390]){
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();let upload;
  const errors=[];page.on('pageerror',error=>errors.push(error.stack || error.message));
  await page.addInitScript(()=>localStorage.setItem('dikongkong_token','fixture'));
  const users=[{featureCode:'000001',username:'小星',nickname:'小星',avatarUrl:'https://avatars.fixture/1.png'},
   {featureCode:'000002',username:'阿杰',nickname:'阿杰',avatarUrl:'https://avatars.fixture/2.png'},
   {featureCode:'000003',username:'飞友三',nickname:'飞友三',avatarUrl:'https://avatars.fixture/3.png'}];
  let releases=[{id:1,versionName:'2.4.1',versionCode:19,sizeBytes:1024,downloadUrl:'/fixture.apk',selected:true,
   acknowledgedUserCodes:['000001'],acknowledgedUsers:[users[0]]}];
  const saves=[];
  await page.route('https://avatars.fixture/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="16" fill="#4c83e5"/></svg>'}));
  await page.route('**/api/**',async route=>{
   const request=route.request(),url=new URL(request.url());let data={};
   if(url.hostname !== '127.0.0.1') return route.continue();
   if(url.pathname==='/api/android/app-releases'){
    if(request.method()==='POST'){
     upload=request.postDataBuffer().toString();releases=[{...releases[0],id:2,versionName:'2.4.2',versionCode:20,acknowledgedUserCodes:['000002','000003'],acknowledgedUsers:users.slice(1)}];data=releases[0];
    }else data=releases;
   }else if(/\/android\/app-releases\/\d+\/acknowledgements$/.test(url.pathname)){
    const body=request.postDataJSON();saves.push(body);releases[0].acknowledgedUserCodes=body.userCodes;releases[0].acknowledgedUsers=body.userCodes.map(code=>users.find(user=>user.featureCode===code));data=releases[0];
   }else if(url.pathname==='/api/admin/users/search'||url.pathname==='/api/admin/users'){
    const keyword=url.searchParams.get('keyword')||'';data={content:users.filter(user=>user.username.includes(keyword)||user.featureCode.includes(keyword)),totalElements:3,page:0,size:20};
   }
   return route.fulfill({json:{success:true,data}});
  });
  await page.goto('http://127.0.0.1:5196/admin/settings');
  await page.getByRole('tab',{name:'Android 设置',exact:true}).click();
  const card=page.locator('.apk-manager');await card.waitFor();await page.setViewportSize({width,height:1000});
  await card.getByRole('button',{name:'编辑鸣谢',exact:true}).click();
  let modal=page.locator('.ant-modal-content').filter({hasText:'2.4.1 · 鸣谢用户'});await modal.waitFor();
  assert.equal(await modal.locator('.ant-select-selection-item:has(.ant-select-selection-item-remove)').innerText(),'小星');
  const edit=modal.getByRole('combobox');await edit.click();await edit.fill('000002');
  await page.locator('.ant-select-dropdown:visible').getByText('阿杰',{exact:true}).last().click();await page.keyboard.press('Escape');
  await page.locator('.ant-select-dropdown:visible').waitFor({state:'hidden'});
  await modal.locator('.ant-modal-title').click();
  await modal.screenshot({path:`build/release-acknowledgements/editor-${width}.png`});
  await modal.getByRole('button',{name:/保\s*存/}).click();await modal.waitFor({state:'hidden'});
  assert.deepEqual(saves.at(-1).userCodes,['000001','000002']);
  await card.getByRole('button',{name:'编辑鸣谢',exact:true}).click();await modal.waitFor();
  await modal.locator('.ant-select-selection-item-remove').first().click();await modal.locator('.ant-select-selection-item-remove').first().click();
  await modal.getByRole('button',{name:/保\s*存/}).click();await modal.waitFor({state:'hidden'});assert.deepEqual(saves.at(-1).userCodes,[]);
  const picker=card.getByRole('combobox').first();await picker.click();await picker.fill('阿杰');await page.locator('.ant-select-dropdown:visible').getByText('阿杰',{exact:true}).last().click();
  await picker.fill('飞友三');await page.locator('.ant-select-dropdown:visible').getByText('飞友三',{exact:true}).last().click();await page.keyboard.press('Escape');
  await page.locator('.ant-select-dropdown:visible').waitFor({state:'hidden'});
  await card.getByLabel('选择 APK 安装包').setInputFiles({name:'fixture.apk',mimeType:'application/vnd.android.package-archive',buffer:Buffer.from('fixture-only')});
  await card.screenshot({path:`build/release-acknowledgements/upload-${width}.png`});
  await card.getByRole('button',{name:'上传并发布',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.apk-current strong')?.textContent.includes('2.4.2'));
  assert(upload.includes('name="acknowledgedUserCodes"\r\n\r\n000002'));assert(upload.includes('name="acknowledgedUserCodes"\r\n\r\n000003'));
  assert.equal(await card.locator('.ant-select-selection-item:has(.ant-select-selection-item-remove)').count(),0,'upload draft resets after publishing');
  assert.deepEqual(errors,[]);await context.close();
 }console.log('PASS acknowledgement admin at desktop/mobile: remote search, multiple selection, historical edit, clear, upload payload and draft reset.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
