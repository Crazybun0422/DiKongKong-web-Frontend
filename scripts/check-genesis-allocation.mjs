import assert from 'node:assert/strict'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { chromium } from 'playwright'

const entry = '/genesis-allocation-fixture.js'
const server = await createServer({ configFile:false, logLevel:'error', optimizeDeps:{entries:[],include:['vue','ant-design-vue','axios']},
  define:{'import.meta.env.VITE_API_BASE_URL':JSON.stringify('/api')},
  server:{host:'127.0.0.1',port:0},plugins:[vue(),{
    name:'genesis-allocation-test', resolveId:id=>id===entry?id:null,
    load:id=>id===entry?`import {createApp} from 'vue';import Antd from 'ant-design-vue';
      import Panel from '/src/components/GenesisGiftPanel.vue';localStorage.setItem('dikongkong_token','test');
      createApp(Panel).use(Antd).mount('#app');`:null,
    configureServer(s){ s.middlewares.use('/__genesis',(_,res)=>{
      res.setHeader('Content-Type','text/html; charset=utf-8')
      res.end(`<meta name="viewport" content="width=device-width, initial-scale=1"><div id="app"></div><script type="module" src="${entry}"></script>`)
    }) }
  }]})
let browser
try {
  await server.listen()
  browser=await chromium.launch()
  for(const width of [390,1280]) {
    const page=await browser.newPage({viewport:{width,height:840}})
    const errors=[],writes=[]
    page.on('pageerror',e=>errors.push(e.message))
    const state={featureCode:'ABC123',username:'测试飞友',founder:false,remaining:0,revision:'first',
      halls:[{code:'EQUIPMENT',name:'整机与装备馆'}],
      booths:Array.from({length:100},(_,i)=>({id:i+1,number:i+1,hallCode:'EQUIPMENT',state:i===1?'OCCUPIED':'EMPTY',bound:false}))}
    await page.route('**/api/admin/users/member/genesis/ABC123',async route=>{
      const req=route.request()
      assert.equal(req.headers().authorization,'Bearer test')
      if(req.method()==='PUT') {
        const payload=req.postDataJSON()
        writes.push(payload)
        state.revision='updated'
        state.founder=true
        state.remaining=payload.total-payload.positions.length
        for(const b of state.booths) if(b.state!=='OCCUPIED') b.state=payload.positions.some(p=>p.boothId===b.id)?'MINE':'EMPTY'
      }
      await route.fulfill({json:{success:true,data:state}})
    })
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__genesis`)
    await page.getByPlaceholder('输入用户低空号').fill('abc123')
    await page.getByRole('button',{name:'查询用户'}).click()
    await page.getByLabel('展位总数').fill('3')
    await page.locator('.location-select').click()
    await page.getByTitle('整机与装备馆 · A区 · A001',{exact:true}).click()
    await page.getByText('已指定 1 个，用户可自选 2 个').waitFor()
    await page.getByRole('button',{name:'赠送创世星民',exact:true}).click()
    assert.equal(writes.length,0)
    await page.locator('.ant-modal-confirm .ant-btn-primary').click()
    await page.getByText('已开通创世星民',{exact:true}).waitFor()
    assert.deepEqual(writes[0],{revision:'first',total:3,positions:[{fromId:null,boothId:1}]})
    await page.getByRole('button',{name:/移\s*位/}).click()
    await page.locator('.location-select').click()
    await page.getByTitle('整机与装备馆 · A区 · A003',{exact:true}).click()
    await page.getByLabel('展位总数').fill('1')
    await page.getByRole('button',{name:'保存展位调整'}).click()
    await page.locator('.ant-modal-confirm .ant-btn-primary').click()
    await page.getByText('展位已更新',{exact:true}).waitFor()
    assert.deepEqual(writes[1],{revision:'updated',total:1,positions:[{fromId:1,boothId:3}]})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth))
    assert.deepEqual(errors,[])
    await page.close()
  }
  console.log('PASS: gift and move assigned booths with self-claim balance at mobile and desktop widths')
} finally {await browser?.close();await server.close()}
