"use strict";
(() => {
  const get=id=>document.getElementById(id);
  const canvas=get("view");
  const components=["ambient","diffuse","specular"];
  const defaults={
    yaw:.46,pitch:.42,distance:14.2,shadow:true,resolution:1024,
    extent:7.2,near:2,far:24,bias:.0012,compare:false,reflection:true,
    enabled:[1,1,1],selected:1,highlight:0
  };
  const state={...defaults,enabled:[...defaults.enabled]};
  const materialSpecs=[
    ["ambient","环境光强度",0,1,.01,2],
    ["shine","镜面强度",0,2,.01,2],
    ["gloss","高光指数",1,128,1,0]
  ];
  const shadowSpecs=[
    ["extent","正交半宽",3,14,.1,1],
    ["near","近平面",.1,16,.1,1],
    ["far","远平面",17,40,.1,1],
    ["bias","深度偏移",0,.02,.0001,4]
  ];
  function showError(error) {
    get("error").textContent=error.message || String(error);
    get("error").hidden=false;
    console.error(error);
  }
  try {
    const scene=Courtyard.build();
    const renderer=courtyardRenderer(canvas,scene);
    const initialMaterials=scene.objects.map(material=>({...material}));
    let frame=0;
    function redraw() {
      if(frame) return;
      frame=window.requestAnimFrame(()=>{
        frame=0;
        try { renderer.render(state); } catch(error) { showError(error); }
      });
    }
    function slider(container,prefix,spec,target) {
      const [key,title,min,max,step,digits]=spec;
      const row=document.createElement("div");
      row.className="field slider";
      const label=document.createElement("label");
      const input=document.createElement("input");
      const output=document.createElement("output");
      input.id=prefix+"-"+key;
      label.htmlFor=input.id;
      label.textContent=title;
      Object.assign(input,{type:"range",min,max,step,value:target[key]});
      output.htmlFor=input.id;
      output.value=target[key].toFixed(digits);
      input.addEventListener("input",()=>{
        target[key]=Number(input.value);
        output.value=target[key].toFixed(digits);
        redraw();
      });
      row.append(label,input,output);
      container.append(row);
    }
    function select(id, highlight) {
      const material=scene.objects.find(m=>m.id===id);
      if(!material) {
        state.highlight=0;
        redraw();
        return;
      }
      state.selected=id;
      state.highlight=highlight ? id : 0;
      get("selected").textContent=material.name;
      get("object").value=id;
      const panel=get("material");
      panel.replaceChildren();
      const row=document.createElement("label");
      row.className="field";
      row.textContent="漫反射颜色";
      const color=document.createElement("input");
      color.id="mat-color";
      color.type="color";
      color.value=material.color;
      color.addEventListener("input",()=>{
        material.color=color.value;
        redraw();
      });
      row.append(color);
      panel.append(row);
      for(const spec of materialSpecs) slider(panel,"mat",spec,material);
      redraw();
    }
    for(const material of scene.objects) get("object").add(new Option(material.name,material.id));
    get("object").addEventListener("change",()=>select(Number(get("object").value),true));
    function syncComponents() {
      let mask=0;
      components.forEach((id,i)=>{
        get(id).checked=Boolean(state.enabled[i]);
        mask+=state.enabled[i]*2**i;
      });
      get("presets").querySelectorAll("button").forEach(button=>{
        button.setAttribute("aria-pressed",String(Number(button.dataset.mask)===mask));
      });
      redraw();
    }
    get("presets").addEventListener("click",event=>{
      const mask=Number(event.target.dataset.mask);
      if(!mask) return;
      state.enabled=components.map((id,i)=>(mask>>i)&1);
      state.highlight=0;
      syncComponents();
    });
    components.forEach((id,i)=>get(id).addEventListener("change",()=>{
      state.enabled[i]=Number(get(id).checked);
      syncComponents();
    }));
    function syncComparison() {
      get("right-label").hidden=get("divider").hidden=!state.compare;
    }
    for(const id of ["shadow","compare","reflection"]) get(id).addEventListener("change",()=>{
      state[id]=get(id).checked;
      syncComparison();
      redraw();
    });
    get("resolution").addEventListener("change",()=>{
      state.resolution=Number(get("resolution").value);
      redraw();
    });
    let drag=null;
    const clamp=(value,lo,hi)=>Math.max(lo,Math.min(value,hi));
    canvas.addEventListener("pointerdown",event=>{
      if(event.button!==0 || drag) return;
      canvas.setPointerCapture(event.pointerId);
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,yaw:state.yaw,pitch:state.pitch};
    });
    canvas.addEventListener("pointermove",event=>{
      if(!drag || event.pointerId!==drag.id) return;
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if(Math.hypot(dx,dy)>5) drag.moved=true;
      if(!drag.moved) return;
      state.yaw=clamp(drag.yaw-dx*.008,-.24,1.18);
      state.pitch=clamp(drag.pitch+dy*.007,.1,1.19);
      redraw();
    });
    canvas.addEventListener("pointerup",event=>{
      if(!drag || event.pointerId!==drag.id) return;
      try {
        if(!drag.moved) {
          const rect=canvas.getBoundingClientRect();
          if(event.clientX>=rect.left && event.clientX<rect.right &&
             event.clientY>=rect.top && event.clientY<rect.bottom) {
            select(renderer.pick(state,event.clientX,event.clientY),true);
          }
        }
      } catch(error) { showError(error); }
      drag=null;
    });
    for(const event of ["pointercancel","lostpointercapture"]) {
      canvas.addEventListener(event,()=>{drag=null;});
    }
    canvas.addEventListener("wheel",event=>{
      event.preventDefault();
      const delta=event.deltaMode===1 ? event.deltaY*16 : event.deltaY;
      state.distance=clamp(state.distance*Math.exp(delta*.001),7,26);
      redraw();
    },{passive:false});
    function reset() {
      Object.assign(state,defaults,{enabled:[...defaults.enabled]});
      scene.objects.forEach((material,i)=>Object.assign(material,initialMaterials[i]));
      const controls=get("shadow-controls");
      controls.replaceChildren();
      for(const spec of shadowSpecs) slider(controls,"shadow",spec,state);
      for(const id of ["shadow","compare","reflection"]) get(id).checked=state[id];
      get("resolution").value=state.resolution;
      syncComparison();
      syncComponents();
      select(1,false);
    }
    get("reset").addEventListener("click",reset);
    new ResizeObserver(redraw).observe(canvas);
    reset();
  } catch(error) { showError(error); }
})();
