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
// Bound each suite independently. Individual UI waits still fail after 10 seconds.
const deadline = phase => setTimeout(() => fail(phase + " timed out"), 75000);
let watchdog = deadline("Editor layout and theme checks");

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
    // Composite the actual tooltip CSS over both extremes of footage.
    const hint = await run(`(() => {
      const node=document.createElement('span');
      node.className='control-tooltip';
      document.body.append(node);
      const style=getComputedStyle(node);
      const ctx=document.createElement('canvas').getContext('2d');
      const pixel=(color,base)=>{
        ctx.clearRect(0,0,1,1);
        if (base) {ctx.fillStyle=base;ctx.fillRect(0,0,1,1);}
        ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
        return [...ctx.getImageData(0,0,1,1).data];
      };
      const result={opacity:style.opacity,text:pixel(style.color),fill:pixel(style.backgroundColor),
        surfaces:['black','white'].map(base=>pixel(style.backgroundColor,base))};
      node.remove();
      return result;
    })()`);
    assert.equal(hint.opacity,"1");
    assert.equal(hint.text[3],255);
    assert.ok(Math.abs(hint.fill[3]-235)<=1);
    const hexColor = channels => "#"+channels.slice(0,3).map(n=>n.toString(16).padStart(2,"0")).join("");
    for (const surface of hint.surfaces) {
      const ratio=contrast(hexColor(hint.text),hexColor(surface));
      assert.ok(ratio>=4.5,`${mode} tooltip contrast ${ratio}`);
      process.stdout.write(`${mode} tooltip contrast ${ratio.toFixed(2)}\n`);
    }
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
  await run("document.querySelector('#show-tooltips').click()");
  await wait("document.querySelector('#show-tooltips').getAttribute('aria-checked')==='false'");
  await selectMode("light");
  await run("[...document.querySelectorAll('.theme-accents button')].find(b=>b.textContent.includes('Green')).click()");
  await closeSettings();
  await win.loadURL(process.env.REVIEW_URL);
  await wait("document.querySelector('.recent button:enabled')");
  assert.equal(await run("window.firstScheme"), "light");
  await checkProjects("light","Green");
  assert.equal(await run("getComputedStyle(document.querySelector('.project-banner .primary')).backgroundColor"),rgb(accents.Green));
  await openAppearance();
  assert.equal(await run("document.querySelector('#show-tooltips').getAttribute('aria-checked')"),"false");
  await run("document.querySelector('#show-tooltips').click()");
  await wait("document.querySelector('#show-tooltips').getAttribute('aria-checked')==='true'");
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
  await wait("document.querySelector('.regional-preview-canvas')?.width===960");
  await paint();
  const timelinePixels = await run(`(() => {
    const canvas = document.querySelector('.regional-preview-canvas');
    const img = [...document.querySelectorAll('.preview-frame img')].find(el=>el.naturalWidth>0);
    const base=document.createElement('canvas');
    base.width=canvas.width; base.height=canvas.height;
    const ctx=base.getContext('2d');
    ctx.drawImage(img,0,0,base.width,base.height);
    const pixel=(c,x)=>Array.from(c.getImageData(x,270,1,1).data);
    const output=canvas.getContext('2d');
    return { base:pixel(ctx,480), rendered:pixel(output,480), edge:pixel(output,10) };
  })()`);
  assert.equal(timelinePixels.edge[3],0,"Tint filled a transparent zoom edge");
  assert.equal(timelinePixels.rendered[3],255,"Timeline picture missing");
  for (const channel of [0,1,2]) {
    const expected=timelinePixels.base[channel]*0.65+(channel===0?255*0.35:0);
    assert.ok(Math.abs(timelinePixels.rendered[channel]-expected)<10,"Timeline tint mismatch on channel "+channel);
  }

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
  clearTimeout(watchdog);
  watchdog = deadline("Motion Lab and preset checks");
  await run("document.querySelector('.shell-menu').click()");
  await wait("document.querySelector('[role=menuitem]')");
  await run("[...document.querySelectorAll('[role=menuitem]')].find(b=>b.textContent==='Motion Lab').click()");
  await wait("document.querySelector('.animation-library-controls button:first-of-type:enabled') && document.querySelector('#animation-layout')");
  await run("document.querySelector('.animation-creator [data-modal-initial-focus]').dispatchEvent(new MouseEvent('mouseover',{bubbles:true}))");
  await wait("document.querySelector('dialog .control-tooltip')?.textContent==='Close Motion Lab'");
  assert.ok(await run(`(() => {
    const tip=document.querySelector("dialog .control-tooltip");
    const r=tip.getBoundingClientRect();
    return r.width>0 && r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight &&
      getComputedStyle(tip).pointerEvents==="none";
  })()`));
  await run("document.querySelector('.animation-creator [data-modal-initial-focus]').dispatchEvent(new MouseEvent('mouseout',{bubbles:true}))");
  await wait("!document.querySelector('dialog .control-tooltip')");
  await run("document.querySelector('.motion-properties-toggle').click()");
  await wait("document.querySelector('#animation-layout').offsetWidth>0");
  await run(`(() => {
    const layout=document.querySelector('#animation-layout');
    layout.value='quarters';
    layout.dispatchEvent(new Event('change',{bubbles:true}));
  })()`);
  assert.equal(await run("document.querySelector('.animation-creator #animation-picture, .animation-creator video, .animation-creator img')===null"),true);
  await wait("document.querySelectorAll('.animation-region').length===4 && document.querySelectorAll('.animation-sample-piece .motion-reference').length===4 && document.querySelector('.animation-preview-controls .primary:enabled')");
  await run("document.querySelector('.motion-properties .motion-dismiss').click()");
  await run("document.querySelectorAll('.animation-region')[1].click()");
  await wait("document.querySelector('.animation-region-settings h2').textContent==='Region 2'");
  for (const [width,height] of [[600,740],[900,680],[1440,900]]) {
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
        const strip=root.querySelector('.motion-rail').getBoundingClientRect();
        return {visible:box.height>100 && box.bottom<=strip.top && strip.bottom<=innerHeight,
          region:root.querySelector('.animation-region[aria-pressed=true]').textContent,
          overflow:root.scrollWidth-root.clientWidth, colors:[
          style('.animation-preview-controls .primary').backgroundColor,
          style('.animation-region[aria-pressed=true] span').backgroundColor,
          style('.animation-region[aria-pressed=false] span').color,
          style('.animation-region-settings').backgroundColor,
          style('.animation-library input').backgroundColor],
          x:Math.round(box.left+box.width/4), y:Math.round(box.top+box.height/4)};
      })()`);
      assert.equal(state.overflow,0,"Creator overflow");
      assert.ok(state.visible,"Motion Lab picture and transport must fit together");
      assert.equal(state.region,"2");
      assert.deepEqual(state.colors,[accents[accent],accents[accent],indicators.ink,themes[mode].bg,themes[mode].field].map(rgb));
      await capture(mode+"-creator-"+width);
      const pixels=(await page.capturePage({x:state.x,y:state.y,width:24,height:24})).toBitmap();
      assert.ok(pixels.length && (!sample || sample.equals(pixels)), "Creator sample changed with theme");
      sample=pixels;
    }
  }
  // The reference scene must change only in region 2 and recover exactly on removal.
  const choose = async (selector, value) => {
    await run(`(() => {
      const select=document.querySelector(${JSON.stringify(selector)});
      select.value=${JSON.stringify(value)};
      select.dispatchEvent(new Event('change',{bubbles:true}));
    })()`);
    await paint();
  };
  await choose("#creator-entrance","entrance.zoom");
  await wait("document.querySelector('.motion-effects select')");
  // Zoom starts near zero. At frame 1 the sun is entirely outside the
  // fixed sample. Step into the active effect and verify the geometry.
  for (let frame = 1; frame <= 5; frame++) {
    await run(`document.querySelector('[aria-label="Next preview frame"]').click()`);
    await wait(`document.querySelector('.animation-creator [aria-label="Preview frame"]').valueAsNumber === ${frame}`);
  }
  await paint();
  const regionVisible = await run(`(() => {
    const stage = document.querySelector('.animation-sample').getBoundingClientRect();
    const region = document.querySelectorAll('.animation-sample-piece')[1].getBoundingClientRect();
    const x = stage.x + 0.81 * stage.width;
    const y = stage.y + stage.height / 4;
    return region.left < x && x < region.right && region.top < y && y < region.bottom;
  })()`);
  assert.ok(regionVisible, "Zoomed region 2 must cover the Tint and Shake sample center");
  const samples = async () => {
    const box=await run("document.querySelector('.animation-sample').getBoundingClientRect().toJSON()");
    // Include the sun's right edge. Its solid center cannot reveal translation.
    return Promise.all([0.25,0.81].map(async fraction => (await page.capturePage({
      x:Math.round(box.x+fraction*box.width)-32, y:Math.round(box.y+box.height/4)-16, width:64, height:32
    })).toBitmap()));
  };
  const before=await samples();
  await choose(".motion-effects select","entrance.tint");
  await wait("document.querySelectorAll('.animation-sample-piece')[1].style.filter.includes('url')");
  await paint();
  const tinted=await samples();
  assert.ok(before[0].length && before[0].equals(tinted[0]),"Tint leaked into another region");
  assert.ok(before[1].length && !before[1].equals(tinted[1]),"Tint did not affect reference pixels");
  await choose(".motion-effects select","entrance.shake");
  await paint();
  const combined=await samples();
  assert.ok(!combined[1].equals(tinted[1]),"Shake did not displace reference pixels");
  await capture("motion-effects");
  for (let i=0;i<2;i++) {
    await run("document.querySelector('.motion-effects button').click()");
    await paint();
  }
  const after=await samples();
  assert.ok(before.every((pixels,i)=>pixels.equals(after[i])),"Removing effects changed the baseline");
  await run("document.querySelector('.motion-designs button').click()");
  const clickLabel = label => run(`[...document.querySelectorAll('.animation-creator button')].find(b=>b.textContent===${JSON.stringify(label)}).click()`);
  await clickLabel("Load design");
  await wait("document.querySelector('.creator-discard-dialog .discard-action')");
  await clickLabel("Discard draft and load");
  await wait("document.querySelector('#creator-entrance').value==='entrance.fade'");
  await paint();
  assert.equal(await run("document.querySelectorAll('.animation-sample-piece .motion-reference').length"),4);
  const loaded=await samples();
  assert.ok(before[0].equals(loaded[0]),"Loading a saved fade hid the reference scene");
  await clickLabel("Import preset");
  await wait("document.querySelectorAll('.preset-review .animation-sample-piece').length===4");
  for (const [width,height] of [[1440,900],[600,740]]) {
    win.setContentSize(width,height);
    await wait("innerWidth==="+width+" && innerHeight==="+height);
    await paint();
    const review=await run(`(() => {
      const panel=document.querySelector('.preset-review');
      const modal=panel.closest('dialog');
      return {name:panel.querySelector('input[type=text],input:not([type])').value,
        visible:panel.querySelector('.animation-sample').getBoundingClientRect().height>100,
        overflow:modal.scrollWidth-modal.clientWidth};
    })()`);
    assert.equal(review.name,"Four fades (2)");
    assert.ok(review.visible && review.overflow===0,"Preset review must fit the window");
    await capture("preset-review-"+width);
  }
  const reviewClick = label => run(`[...document.querySelectorAll('.preset-review button')].find(b=>b.textContent===${JSON.stringify(label)}).click()`);
  await reviewClick("Add to library");
  await wait("document.querySelector('.preset-review [role=status]')?.textContent.includes('Added')");
  assert.equal(await run("document.querySelector('.animation-library input').value"),"Four fades");
  assert.equal(await run("document.querySelectorAll('.motion-designs button').length"),2);
  await reviewClick("Open design");
  await wait("!document.querySelector('.preset-review')");
  await wait("document.querySelector('.animation-library input').value==='Four fades (2)'");
  assert.equal(await run("document.querySelectorAll('.motion-effects > div').length"),2);
  await run("document.querySelector('.animation-creator [data-modal-initial-focus]').click()");
  await wait("!document.querySelector('.animation-creator')");
  await run("localStorage.setItem('ve.developer-tools.v1','true'); window.dispatchEvent(new Event('ve-developer-tools-changed'))");
  await wait("document.querySelector('[aria-controls=developer-tools]')");
  await run("document.querySelector('[aria-controls=developer-tools]').click()");
  await wait("document.querySelector('#developer-panel-experiments')?.offsetWidth>0");
  await run("[...document.querySelectorAll('#developer-panel-experiments button')].find(b=>b.textContent==='Open Pop sample').click()");
  await wait("document.querySelector('.preset-review .motion-reference')");
  await paint();
  assert.ok(await run("document.activeElement.matches('.preset-review .primary') && !document.querySelector('dialog .control-tooltip')"),
    "Pop sample should open with Play focused and no tooltip covering the picture");
  for (const [frame,scale] of [[0,0.7],[8,1.08],[14,1],[81,1.08],[89,0.7]]) {
    await run(`(() => {
      const slider=document.querySelector('[aria-label="Pop frame"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(slider,${frame});
      slider.dispatchEvent(new Event('input',{bubbles:true}));
    })()`);
    await paint();
    const measured = await run(`(() => {
      const piece=document.querySelector('.preset-review .animation-sample-piece');
      const picture=piece.getBoundingClientRect(), stage=piece.parentElement.getBoundingClientRect();
      return {scale:picture.width/piece.offsetWidth, dx:picture.x+picture.width/2-stage.x-stage.width/2,
        dy:picture.y+picture.height/2-stage.y-stage.height/2};
    })()`);
    assert.ok(Math.abs(measured.scale-scale)<0.01 && Math.abs(measured.dx)<1 && Math.abs(measured.dy)<1,
      "Pop scale and pivot at frame "+frame);
    if (frame===8) await capture("pop-peak");
  }
  await reviewClick("Close");
  await wait("!document.querySelector('.preset-review')");
  await run("[...document.querySelectorAll('#developer-panel-experiments button')].find(b=>b.textContent==='Open Bounce sample').click()");
  await wait("document.querySelector('.preset-review .motion-reference')");
  const checkBouncePose = async (frame, lift) => {
    await run(`(() => {
      const slider=document.querySelector('[aria-label="Bounce frame"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(slider,${frame});
      slider.dispatchEvent(new Event('input',{bubbles:true}));
    })()`);
    await paint();
    const box=await run(`(() => {
      const piece=document.querySelector('.preset-review .animation-sample-piece');
      const picture=piece.getBoundingClientRect(), stage=piece.parentElement.getBoundingClientRect();
      return {dx:picture.x+picture.width/2-stage.x-stage.width/2,
        lift:(stage.y+stage.height/2-picture.y-picture.height/2)/picture.height,
        height:picture.height/piece.parentElement.clientHeight};
    })()`);
    assert.ok(Math.abs(box.dx)<1 && Math.abs(box.lift-lift)<0.001 && Math.abs(box.height-0.55)<0.001,
      "Bounce keeps its size and moves vertically at frame "+frame);
    if (frame===12) await capture("bounce-rebound");
  };
  for (const [frame,lift] of [[0,0.2],[8,0],[12,0.06],[16,0],[18,0.02],[20,0],[89,0]]) {
    await checkBouncePose(frame,lift);
  }
  for (const [strength, lift] of [[0,0],[100,0.16]]) {
    await run(`(() => {
      const slider=document.querySelector('[aria-label="Bounciness"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(slider,${strength});
      slider.dispatchEvent(new Event('input',{bubbles:true}));
    })()`);
    await paint();
    const peak=await run(`(() => {
      const picture=document.querySelector('.preset-review .animation-sample-piece');
      const stage=picture.parentElement.getBoundingClientRect(), box=picture.getBoundingClientRect();
      const modal=picture.closest("dialog");
      return {lift:(stage.y+stage.height/2-box.y-box.height/2)/box.height,
        fits:modal.scrollWidth<=modal.clientWidth && modal.scrollHeight<=modal.clientHeight};
    })()`);
    assert.ok(peak.fits && Math.abs(peak.lift-lift)<0.001, "Bounce strength preview and controls fit");
  }
  await capture("bounce-strength");
  for (const [frame,lift] of [[27,0.12],[36,0.06],[43,0.03],[48,0.015],[50,0],[89,0]]) {
    await checkBouncePose(frame,lift);
  }
  await reviewClick("Close");
  await wait("!document.querySelector('.preset-review')");
  clearTimeout(watchdog);
  win.destroy();
  app.quit();
}
app.whenReady().then(check).catch(fail);
