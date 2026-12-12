"""Optional isolated Chromium test. Requires Python playwright and Chromium.
Tests real browser CSS/event primitives only; does NOT render React/Next.js."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
css=(Path(__file__).resolve().parents[1]/'app/components/workspace/grid.css').read_text()
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
    try:
        page=browser.new_page(viewport={'width':1000,'height':700})
        page.set_content('<style>'+css+'</style><div class="ops-grid-scroll"><table class="ops-grid-table" style="width:2660px"><colgroup><col style="width:100px">'+('<col style="width:160px">'*16)+'</colgroup><thead><tr><th class="ops-grid-ref">Pos</th>'+('<th>Header</th>'*16)+'</tr></thead><tbody>'+''.join('<tr><td class="ops-grid-ref">'+str(i+1)+'</td>'+''.join(f'<td tabindex="-1" class="ops-grid-cell" id="c{i}-{j}">0100</td>' for j in range(16))+'</tr>' for i in range(200))+'</tbody></table></div>')
        page.evaluate('''()=>{window.events=[];const el=document.querySelector('#c0-0');el.addEventListener('pointerdown',e=>e.preventDefault());el.addEventListener('click',()=>{window.events.push('click');el.focus()});el.addEventListener('dblclick',()=>window.events.push('dblclick'));el.addEventListener('copy',e=>{e.preventDefault();e.clipboardData.setData('text/plain','0100');window.events.push('copy')})}''')
        page.locator('#c0-0').dblclick();page.keyboard.press('Control+c');events=page.evaluate('window.events')
        assert events.count('click')==2 and 'dblclick' in events and 'copy' in events
        print('PASS isolated click, double-click and native copy events:',events)
        positions=page.evaluate('''()=>{const s=document.querySelector('.ops-grid-scroll'), h=document.querySelector('thead th'),r=document.querySelector('tbody tr:nth-child(30) td');const before=h.getBoundingClientRect();s.scrollTop=1000;s.scrollLeft=500;const after=h.getBoundingClientRect(),ref=r.getBoundingClientRect();return {headerBefore:[before.x,before.y],headerAfter:[after.x,after.y],rowRefX:ref.x,viewportX:s.getBoundingClientRect().x}}''')
        assert abs(positions['headerBefore'][0]-positions['headerAfter'][0])<2 and abs(positions['headerBefore'][1]-positions['headerAfter'][1])<2 and abs(positions['rowRefX']-positions['viewportX'])<2
        print('PASS isolated sticky header and frozen reference area:',positions)
    finally:
        browser.close()
