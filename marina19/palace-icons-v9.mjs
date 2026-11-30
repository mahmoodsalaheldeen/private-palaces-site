// Code-native, illustrative massing symbols, not traced architectural boundaries.
// rectangle: [origin, widthCorner, oppositeCorner, depthCorner], in any shared
// coordinate frame. mapPoint is applied after placement. This helper never
// decides whether a building fits a parcel or whether setbacks are satisfied.
export const {palaceIconMarkup,palaceFootprintPath}=(()=>{
  const models=Object.freeze({
    A:{
      width:21,depth:24.7,label:'رمز توضيحي للنموذج A على هيئة H',
      rings:[[
        [0,0],[7.9/21,0],[7.9/21,6.9/24.7],[13.1/21,6.9/24.7],
        [13.1/21,0],[1,0],[1,1],[13.1/21,1],
        [13.1/21,17.8/24.7],[7.9/21,17.8/24.7],[7.9/21,1],[0,1]
      ]]
    },
    B:{
      width:21.6,depth:26.1,label:'رمز توضيحي للنموذج B بفناء داخلي',
      // The main mass is 21.6 x 21.7; the two 2.2 m projecting lobbies
      // preserve the complete 26.1 m envelope. The courtyard is symbolic.
      rings:[[
        [0,2.2/26.1],[6.7/21.6,2.2/26.1],[6.7/21.6,0],
        [14.9/21.6,0],[14.9/21.6,2.2/26.1],[1,2.2/26.1],
        [1,23.9/26.1],[14.9/21.6,23.9/26.1],[14.9/21.6,1],
        [6.7/21.6,1],[6.7/21.6,23.9/26.1],[0,23.9/26.1]
      ],[
        // Reverse winding keeps the courtyard open with nonzero fill too.
        [.375,.37],[.375,.63],[.625,.63],[.625,.37]
      ]]
    },
    C:{
      width:30,depth:15,label:'رمز توضيحي للنموذج C المستطيل',
      rings:[[[0,0],[1,0],[1,1],[0,1]]]
    },
    M700:{
      width:23,depth:14,rings:[[[0,0],[1,0],[1,1],[0,1]]]
    },
    M500A:{
      width:19.4,depth:12.2,rings:[[[0,0],[1,0],[1,1],[0,1]]]
    },
    M500B:{
      width:16.7,depth:12.2,rings:[[[0,0],[1,0],[1,1],[0,1]]]
    }
  });
  const known=id=>typeof id==='string'&&Object.prototype.hasOwnProperty.call(models,id);
  const finitePoint=p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1]);
  const number=n=>String(Math.abs(n)<.0005?0:Number(n.toFixed(3)));

  function palaceFootprintPath(id,rectangle,mapPoint=p=>p){
    if(!known(id)||!Array.isArray(rectangle)||rectangle.length!==4||!rectangle.every(finitePoint)||typeof mapPoint!=='function')return'';
    const model=models[id],[a,b,,d]=rectangle;
    const widthAxis=[b[0]-a[0],b[1]-a[1]],depthAxis=[d[0]-a[0],d[1]-a[1]];
    const width=Math.hypot(...widthAxis),depth=Math.hypot(...depthAxis);
    const determinant=widthAxis[0]*depthAxis[1]-widthAxis[1]*depthAxis[0];
    if(width<=1e-9||depth<=1e-9||!Number.isFinite(determinant)||Math.abs(determinant)<=width*depth*1e-10)return'';
    const directScale=Math.min(width/model.width,depth/model.depth);
    const turnedScale=Math.min(width/model.depth,depth/model.width);
    const turned=turnedScale>directScale*(1+1e-12),scale=turned?turnedScale:directScale;
    const spanU=(turned?model.depth:model.width)*scale/width;
    const spanV=(turned?model.width:model.depth)*scale/depth;
    const insetU=(1-spanU)/2,insetV=(1-spanV)/2;
    const place=point=>{
      const u=insetU+(turned?1-point[1]:point[0])*spanU;
      const v=insetV+(turned?point[0]:point[1])*spanV;
      return mapPoint([a[0]+widthAxis[0]*u+depthAxis[0]*v,a[1]+widthAxis[1]*u+depthAxis[1]*v]);
    };
    try{
      const rings=model.rings.map(ring=>ring.map(place));
      if(rings.some(ring=>ring.some(point=>!finitePoint(point))))return'';
      return rings.map(ring=>ring.map((p,i)=>(i?'L':'M')+number(p[0])+' '+number(p[1])).join(' ')+' Z').join(' ');
    }catch{return''}
  }

  function palaceIconMarkup(id){
    // The three palace selector chips stay A/B/C. Other models are supported
    // only by the placement-path helper as illustrative rectangular masses.
    if(!['A','B','C'].includes(id))return'';
    const path=palaceFootprintPath(id,[[6,6],[42,6],[42,42],[6,42]]);
    return'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48" class="palace-shape-icon" data-palace-shape="'+id+'" data-illustrative="true" aria-hidden="true" focusable="false"><title>'+models[id].label+'</title><path d="'+path+'" fill="currentColor" fill-rule="evenodd" clip-rule="evenodd"/></svg>';
  }
  return{palaceIconMarkup,palaceFootprintPath};
})();
