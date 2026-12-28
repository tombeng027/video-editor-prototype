/* eslint-disable @typescript-eslint/no-require-imports */
/* global require */
const { app, BrowserWindow, dialog, nativeTheme } = require("electron");
const process = require("node:process");
const { setTimeout, clearTimeout } = require("node:timers");
const { join } = require("node:path");
const { writeFileSync } = require("node:fs");
const assert = require("node:assert/strict");
const dir = process.env.REVIEW_DIR;
app.setPath("userData", join(dir, "profile"));
app.disableHardwareAcceleration();
function fail(error) {
  process.stderr.write(String(error.stack ?? error) + "\n");
  app.exit(1);
}
dialog.showErrorBox = (title, msg) => fail(title + " " + msg);
process.on("uncaughtException", fail);
process.on("unhandledRejection", fail);
const watchdog = setTimeout(() => fail("Renderer check timed out"), 75000);

async function check() {
  const { contrast } = await import("./contrast.mjs");
  const rgb = hex => "rgb(" + hex.slice(1).match(/../g).map(n => parseInt(n,16)).join(", ") + ")";
  const win = new BrowserWindow({ show: false, frame: false, enableLargerThanScreen: true,
    webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false } });
  const page = win.webContents;
  const run = script => page.executeJavaScript(script);
  const wait = expression => run(`new Promise(resolve => {
    const start = performance.now();
    const tick = () => (${expression}) ? resolve(true) : performance.now()-start>10000 ? resolve(false) : requestAnimationFrame(tick);
    tick();
  })`).then(ok=>assert.ok(ok,"Timed out waiting for "+expression));
  const paint = () => run("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
  await win.loadURL(process.env.REVIEW_URL);
  await wait("document.querySelector('.recent button:enabled')");
  const { themes, accents, indicators } = await run(`import('/src/theme.ts').then(({themes, accents, indicators}) =>
    ({themes, accents, indicators}))`);
  assert.equal(await run("document.documentElement.style.colorScheme"), "dark");
  assert.equal(await run("getComputedStyle(document.querySelector('.project-banner .primary')).backgroundColor"), rgb(accents.Purple));
  const openAppearance = async () => {
    await run("document.querySelector('#toggle-settings').click()");
    await wait("document.querySelector('.settings-nav')");
    await run("[...document.querySelectorAll('.settings-nav button')].find(b=>b.textContent==='Appearance').click()");
    await wait("document.querySelector('.theme-settings select') && document.querySelector('#startup-window')");
  };
  const selectMode = mode => run(`(()=>{
    const select=document.querySelector('.theme-settings select');
    select.value='${mode}';
    select.dispatchEvent(new Event('change',{bubbles:true}));
  })()`);
  const closeSettings = async () => {
    await run("document.querySelector('.settings-header button').click()");
    await wait("!document.querySelector('.settings-dialog')");
  };
  const capture = async name => {
    await paint();
    writeFileSync(join(dir,name+".png"),(await page.capturePage()).toPNG());
  };
  const checkProjects = async (mode,accent) => {
    const palette=themes[mode];
    assert.ok((await run("window.firstStartup")).includes(rgb(palette["startup-glow"])), "Startup gradient");
    await run("Promise.all(document.getAnimations().filter(a=>a.animationName==='studio-reveal').map(a=>a.finished)).then(()=>true)");
    assert.equal(await run("getComputedStyle(document.querySelector('.project-banner h1')).color"),rgb(palette["hero-label"]));
    await capture(mode+"-home");
    await run("document.querySelector('.project-banner .primary').click()");
    await wait("document.querySelector('#project-location')?.value==='C:/sample' && document.querySelector('.canvas-shapes [aria-pressed=true]')");
    assert.equal(await run("getComputedStyle(document.querySelector('.canvas-shapes [aria-pressed=true]')).backgroundColor"),rgb(palette.selected));
    await run("document.querySelector('.new-project .primary').scrollIntoView({block:'nearest'})");
    await paint();
    const submit = await run(`(()=>{
      const button=document.querySelector('.new-project .primary:enabled');
      const r=button.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);
      if(document.elementFromPoint(x,y)!==button) throw Error("Create button obstructed");
      return {x,y};
    })()`);
    page.sendInputEvent({type:"mouseMove",...submit});
    await wait("document.querySelector('.new-project .primary:enabled:hover')");
    assert.equal(await run("getComputedStyle(document.querySelector('.new-project .primary')).backgroundColor"),rgb(accents[accent]));
    await capture(mode+"-create");
    await run("document.querySelector('.new-project header button').click()");
    await wait("!document.querySelector('.new-project')");
  };
  win.setContentSize(900,680);
  await wait("innerWidth===900 && innerHeight===680");
  await checkProjects("dark","Purple");
  nativeTheme.themeSource = "dark";
  await openAppearance();
  await selectMode("light");
  await run("[...document.querySelectorAll('.theme-accents button')].find(b=>b.textContent.includes('Green')).click()");
  await closeSettings();
  await win.loadURL(process.env.REVIEW_URL);
  await wait("document.querySelector('.recent button:enabled')");
  assert.equal(await run("window.firstScheme"), "light");
  await checkProjects("light","Green");
  assert.equal(await run("getComputedStyle(document.querySelector('.project-banner .primary')).backgroundColor"),rgb(accents.Green));
  await openAppearance();
  await selectMode("system");
  await closeSettings();
  await wait("document.documentElement.style.colorScheme==='dark'");
  nativeTheme.themeSource = "light";
  await wait("document.documentElement.style.colorScheme==='light'");
  win.setContentSize(1440,900);
  await wait("innerWidth===1440");
  await run("document.querySelector('.recent button').click()");
  await wait("document.querySelector('.tl-clip')");
  await run("document.fonts.ready.then(()=>true)");
  await wait("document.querySelector('.tl-clip[data-track-kind=video]')");
  const xy = await run("(()=>{const r=document.querySelector('.tl-clip[data-track-kind=video]').getBoundingClientRect(); return {x:Math.round(r.left+28),y:Math.round(r.top+20)}})()");
  for (const type of ["mouseDown", "mouseUp"]) page.sendInputEvent({ ...xy, type, button: "left", clickCount: 1 });
  await wait("document.querySelector('.tl-clip.selected')");
  await wait("[...document.querySelectorAll('.preview-frame img')].some(el=>el.naturalWidth>0)");
  await openAppearance();
  assert.equal(await run("document.querySelector('.theme-settings select').value"),"system");
  await paint();
  writeFileSync(join(dir,"appearance-light.png"),(await page.capturePage()).toPNG());
  win.setContentSize(600,620);
  await wait("innerWidth===600 && innerHeight===620");
  await paint();
  assert.ok(await run(`(() => {
    const panel=document.querySelector('.settings-content');
    const startup=document.querySelector('#startup-window');
    startup.scrollIntoView({block:'nearest'});
    return panel.scrollWidth===panel.clientWidth &&
      startup.getBoundingClientRect().bottom<=panel.getBoundingClientRect().bottom+1;
  })()`),"Startup controls must remain reachable in the smallest window");
  win.setContentSize(1440,900);
  await wait("innerWidth===1440 && innerHeight===900");
  await run("document.querySelector('.theme-settings > button').click()");
  await wait("document.documentElement.style.colorScheme==='dark'");
  await paint();
  writeFileSync(join(dir,"appearance.png"),(await page.capturePage()).toPNG());
  await closeSettings();
  assert.equal(await run("getComputedStyle(document.querySelector('.transport .primary')).backgroundColor"),rgb(accents.Purple));
  assert.ok(await run("!!document.querySelector('.tl-clip.selected')"));
  const apply = (mode = "dark", accent = "Purple") => run(
    `import('/src/appearance.ts').then(m => m.appearance.save(${JSON.stringify({mode, accent})}))`
  );
  // The review window stays hidden. Give only this renderer keyboard focus.
  page.debugger.attach();
  try {
    await page.debugger.sendCommand("Emulation.setFocusEmulationEnabled", { enabled: true });
    await run("document.querySelector('.track-lock').focus()");
    for (const type of ["rawKeyDown", "keyUp"]) {
      await page.debugger.sendCommand("Input.dispatchKeyEvent", {type, key:"Tab", code:"Tab", windowsVirtualKeyCode:9});
    }
    await paint();
    const focus = await run(`(() => {
      const active = document.activeElement;
      return [active.matches('.text-track-label [aria-haspopup=menu]:focus-visible'), getComputedStyle(active).outlineStyle,
        active.outerHTML.slice(0,150)];
    })()`);
    assert.ok(focus[0] && focus[1] !== "none", "Text track menu focus: " + focus);
    await run("document.activeElement.blur()");
  } finally { page.debugger.detach(); }
  const metrics = () => run(`(() => {
    const get = s => document.querySelector(s);
    const box = s => { const r = get(s).getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; };
    return {
      boxes: ['.topbar','.preview-frame','.transport','.tl-clip.selected','.tl-playhead'].map(box),
      overflow: get('.topbar').scrollWidth-get('.topbar').clientWidth,
      transport: get('.transport').scrollWidth-get('.transport').clientWidth,
      speedRoom: get('.transport').getBoundingClientRect().right-get('.playback-rate select').getBoundingClientRect().right,
      scroll: getComputedStyle(get('.transport')).overflowX,
      viewport: getComputedStyle(get('.preview-frame')).backgroundColor,
    };
  })()`);
  for (const [width,height] of [[1440,900],[900,680],[600,740]]) {
    await apply();
    win.setContentSize(width,height);
    await wait("innerWidth===" + width + " && innerHeight===" + height);
    await paint();
    const before = await metrics();
    process.stdout.write("Checking " + width + " × " + height + "\n");
    assert.equal(before.overflow,0,"Header overflow");
    assert.ok(before.speedRoom >= 0,"Playback speed clipped by " + -before.speedRoom + "px");
    assert.ok(before.boxes[1][2] > 0 && before.boxes[1][3] > 0, "Preview hidden");
    if (before.transport > 0) assert.match(before.scroll,/auto|scroll/);
    let preview;
    for (const mode of Object.keys(themes)) {
      for (const accent of Object.keys(accents)) {
        await apply(mode,accent);
        assert.deepEqual(await metrics(),before,mode + " changed editing geometry at " + width);
        const actual = await run(`(() => {
          const sample=document.createElement('span');
          sample.style.color='${accents[accent]}';document.body.append(sample);
          const expected=getComputedStyle(sample).color;sample.remove();
          return ['.transport .primary','.topbar button[aria-label=Export]:enabled'].every(selector=>{
            const style=getComputedStyle(document.querySelector(selector));
            return style.backgroundColor===expected && style.color==='rgb(255, 255, 255)';
          });
        })()`);
        assert.ok(actual,mode+" "+accent+" primary action");
        const ui = await run(`['.topbar','.tl-playhead','.preview-viewport'].map((selector,i)=>{
          const style=getComputedStyle(document.querySelector(selector));
          return i===1?style.borderLeftColor:style.backgroundColor;
        })`);
        assert.deepEqual(ui,[rgb(themes[mode].pane),rgb(indicators.playhead),rgb(indicators.stage)]);
        const controls = await run(`(() => {
          const status = document.createElement('span');
          status.className = 'preview-loading';
          document.querySelector('.preview-frame').append(status);
          try {
            const style = getComputedStyle(status);
            return [style.color, style.backgroundColor, ...['.canvas-aspect select','.playback-rate select'].map(
              selector => getComputedStyle(document.querySelector(selector)).borderTopColor)];
          } finally { status.remove(); }
        })()`);
        assert.deepEqual(controls,[rgb(indicators.ink),rgb(indicators.stage),rgb(themes[mode].thumb),rgb(themes[mode].thumb)]);
        const toggles = await run(`['.preview-tools','.transport'].map(group => {
          const button = document.querySelector(group+' button[aria-pressed=true]');
          return button && getComputedStyle(button).boxShadow;
        })`);
        for (const shadow of toggles) assert.match(shadow,/inset/, "Active Snap and Follow need visible indicators");
        assert.equal(await run("window.frameMode"),mode,"Native frame mode must follow the renderer");
        assert.equal(await run("getComputedStyle(document.querySelector('.asset-browser .primary')).backgroundColor"),rgb(accents[accent]));
        if (accent === "Purple") {
          await paint();
          const shot = await page.capturePage();
          assert.ok(!shot.isEmpty());
          writeFileSync(join(dir, mode + "-" + width + ".png"),shot.toPNG());
          const [x,y,w,h] = before.boxes[1];
          const sample = (await page.capturePage({x: Math.round(x+w/2)-24,y: Math.round(y+h/2)-24,
            width:48,height:48})).toBitmap();
          assert.ok(sample.length > 0);
          if (preview) assert.ok(sample.equals(preview), "Theme altered the center of the preview");
          preview = sample;
        }
        const readStates = () => run(`(() => {
          const copy=document.querySelector('.tl-clip.selected').cloneNode(false);
          const lane=document.querySelector('.tl-lane').cloneNode(false);
          document.querySelector('.tl-lane').after(lane);
          lane.append(copy);
          try {
            return ['',' audio',' text-clip',' offline',' audio offline',' audio',' text-clip',' audio offline'].map((kind,index)=>{
              lane.className='tl-lane'+(index<5?'':' locked-track '+(index===6?'text-lane hidden-text-track':'audio-lane muted'));
              copy.dataset.trackLocked=String(index>=5);
              copy.className='tl-clip'+kind;
              const s=getComputedStyle(copy), fill=s.backgroundColor, shadow=s.boxShadow;
              copy.classList.add('selected');
              const outline = s.boxShadow;
              copy.dataset.compact = "true";
              const compact = s.boxShadow;
              delete copy.dataset.compact;
              return {fill, selected:s.backgroundColor, ink:s.color, outline, compact,
                opacity:s.opacity, pattern:s.backgroundImage, cursor:s.cursor, lock:getComputedStyle(lane).backgroundImage,
                distinct:outline!==shadow, border:s.borderStyle};
            });
          } finally {lane.remove()}
        })()`);
        const states = await readStates();
        const selectionVisible = samples => samples.every(state => state.distinct);
        if (width === 1440 && mode === "dark" && accent === "Purple") {
          const fault = await page.insertCSS(".editor .tl-clip.offline.selected {box-shadow:none!important}");
          assert.ok(!selectionVisible(await readStates()), "Selection fault escaped detection");
          await page.removeInsertedCSS(fault);
          assert.ok(selectionVisible(await readStates()), "Selection did not recover");
        }
        for (const [index,state] of states.entries()) {
          const intended = indicators[["video","audio","title","offline","offline","audio","title","offline"][index]];
          assert.equal(state.opacity,"1","Clip ink and selection must stay opaque");
          if (index>=5) {
            assert.match(state.pattern,/repeating-linear-gradient/);
            assert.match(state.lock,/repeating-linear-gradient/);
            assert.equal(state.cursor,"default");
          } else assert.equal(state.pattern,"none");
          assert.equal(state.fill,rgb(intended));
          assert.equal(state.ink,rgb(indicators.ink));
          assert.ok(contrast(indicators.ink,intended)>=4.5);
          assert.equal(state.fill,state.selected);
          assert.ok(state.distinct,"Missing independent selection indicator");
          assert.ok(state.outline.includes(rgb(indicators.selection)));
          assert.ok(state.compact.includes(rgb(indicators.selection)));
          assert.ok(contrast(indicators.selection,intended)>=3);
        }
        assert.equal(states[3].fill,states[4].fill);
        assert.equal(states[4].border,"dashed");
        assert.equal(states[7].border,"dashed");
        assert.equal(new Set(states.map(x=>x.fill)).size,4);
      }
    }
  }
  // The last matrix size is portrait. Use the real switches and opacity inputs.
  for (const side of ["Assets","Properties"]) {
    const panel = "#workspace-" + side;
    await run(`document.querySelector('#toggle-${side}').click()`);
    await wait(`document.querySelector('${panel}:not([hidden]) .drawer-tools input')`);
    await run(`(() => {
      const slider=document.querySelector('${panel} .drawer-tools input');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(slider,'40');
      slider.dispatchEvent(new Event('input',{bubbles:true}));
    })()`);
    await wait(`document.querySelector('${panel} .drawer-tools input').getAttribute('aria-valuetext')==='40%'`);
    for (const mode of Object.keys(themes)) {
      await apply(mode);
      await paint();
      const result = await run(`(() => {
        const panel=document.querySelector('${panel}');
        const heading=[...panel.querySelectorAll('h2')].find(el=>el.offsetWidth);
        const label=getComputedStyle(heading);
        const ctx=document.createElement('canvas').getContext('2d');
        function blend(...layers) {
          for (const color of layers) {ctx.fillStyle=color;ctx.fillRect(0,0,1,1)}
          return '#'+Array.from(ctx.getImageData(0,0,1,1).data.slice(0,3),n=>n.toString(16).padStart(2,'0')).join('');
        }
        const base=getComputedStyle(panel).backgroundColor;
        return {ink:blend(label.color), backgrounds:['black','white'].map(c=>blend(c,base,label.backgroundColor)),
          opacity:panel.style.opacity,overflow:panel.scrollWidth-panel.clientWidth,
          control:getComputedStyle(panel.querySelector('.drawer-tools')).backgroundColor};
      })()`);
      assert.equal(result.control,rgb(themes[mode].pane));
      assert.equal(result.overflow,0);
      assert.equal(result.opacity,"1");
      for (const bg of result.backgrounds) assert.ok(contrast(result.ink,bg)>=4.5,mode+" "+side+" heading");
      writeFileSync(join(dir,mode+"-"+side+".png"),(await page.capturePage()).toPNG());
      for (const [type,opacity] of [["keydown","0"],["keyup","1"]]) {
        await run(`document.querySelector('${panel} .drawer-tools button').dispatchEvent(new KeyboardEvent('${type}',{key:' ',bubbles:true}))`);
        await wait(`document.querySelector('${panel}').style.opacity==='${opacity}'`);
      }
    }
    await run(`document.querySelector('#toggle-${side}').click()`);
    await wait(`document.querySelector('${panel}').hidden`);
  }
  for (const mode of Object.keys(themes)) {
    await apply(mode);
    await run("document.querySelector('.shell-menu').click()");
    await wait("document.activeElement.matches('[role=menu] [role=menuitem]')");
    assert.equal(await run("getComputedStyle(document.querySelector('[role=menu]')).backgroundColor"),rgb(themes[mode].pane));
    await capture(mode+"-menu");
    await run("[...document.querySelectorAll('[role=menuitem]')].find(b=>b.textContent==='Help').click()");
    await wait("document.querySelector('.help-panel')");
    assert.equal(await run("getComputedStyle(document.querySelector('.help-tabs [aria-selected=true]')).backgroundColor"),rgb(themes[mode].selected));
    await capture(mode+"-help");
    await run("document.querySelector('.help-dialog .row button').click()");
    await wait("!document.querySelector('.help-dialog')");
  }
  await run("document.querySelector('.shell-menu').click()");
  await wait("document.querySelector('[role=menuitem]')");
  await run("[...document.querySelectorAll('[role=menuitem]')].find(b=>b.textContent==='Animation creator').click()");
  await wait("document.querySelector('.animation-library-controls button:first-of-type:enabled') && document.querySelector('#animation-layout')");
  await run(`(() => {
    const layout=document.querySelector('#animation-layout');
    layout.value='quarters';
    layout.dispatchEvent(new Event('change',{bubbles:true}));
  })()`);
  await wait("document.querySelectorAll('.animation-region').length===4 && document.querySelectorAll('.animation-sample-piece canvas').length===4 && document.querySelector('.animation-preview-controls .primary:enabled')");
  await run("document.querySelectorAll('.animation-region')[1].click()");
  await wait("document.querySelector('.animation-region-settings h2').textContent==='Region 2'");
  for (const [width,height] of [[600,740],[1440,900]]) {
    win.setContentSize(width,height);
    await wait("innerWidth==="+width+" && innerHeight==="+height);
    let sample;
    for (const mode of Object.keys(themes)) {
      const accent=mode==="dark"?"Purple":"Green";
      await apply(mode,accent);
      await paint();
      const state=await run(`(() => {
        const root=document.querySelector('.animation-creator');
        const style=s=>getComputedStyle(root.querySelector(s));
        const box=root.querySelector('.animation-sample').getBoundingClientRect();
        return {region:root.querySelector('.animation-region[aria-pressed=true]').textContent,
          overflow:root.scrollWidth-root.clientWidth, colors:[
          style('.animation-preview-controls .primary').backgroundColor,
          style('.animation-region[aria-pressed=true] span').backgroundColor,
          style('.animation-region[aria-pressed=false] span').color,
          style('.animation-region-settings').backgroundColor,
          style('.animation-library input').backgroundColor],
          x:Math.round(box.left+box.width/4), y:Math.round(box.top+box.height/4)};
      })()`);
      assert.equal(state.overflow,0,"Creator overflow");
      assert.equal(state.region,"2");
      assert.deepEqual(state.colors,[accents[accent],accents[accent],indicators.ink,themes[mode].bg,themes[mode].field].map(rgb));
      await capture(mode+"-creator-"+width);
      const pixels=(await page.capturePage({x:state.x,y:state.y,width:24,height:24})).toBitmap();
      assert.ok(pixels.length && (!sample || sample.equals(pixels)), "Creator sample changed with theme");
      sample=pixels;
    }
  }
  clearTimeout(watchdog);
  win.destroy();
  app.quit();
}
app.whenReady().then(check).catch(fail);
