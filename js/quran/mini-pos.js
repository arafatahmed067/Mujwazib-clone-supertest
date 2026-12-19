/* Pure geometry for the floating mini player. No DOM, so it can be unit tested.
   A position is stored as two fractions (0 to 1) of the free area, so it survives rotation and window resizing. */
export const MARGIN=8;
export const DEFAULT_POS={fx:1,fy:1};
const unit=v=>Math.min(1,Math.max(0,v));

/* Reads a saved value. Anything that is not two finite numbers gives the default. */
export function parsePos(raw){
 try{const v=typeof raw==='string'?JSON.parse(raw):raw;
  if(v&&typeof v==='object'&&Number.isFinite(v.fx)&&Number.isFinite(v.fy))return{fx:unit(v.fx),fy:unit(v.fy)}}catch{}
 return{...DEFAULT_POS}}

/* The free area for the player's top-left corner. `nav` is the navigation bar's rectangle, or null.
   A bottom bar lowers maxY; a side bar raises minX; so the player never sits behind either. */
export function bounds({vw,vh,w,h,inset={},nav=null,margin=MARGIN}){
 const i={top:0,right:0,bottom:0,left:0,...inset};
 let minX=margin+i.left,maxX=vw-w-margin-i.right,minY=margin+i.top,maxY=vh-h-margin-i.bottom;
 if(nav&&nav.width>0&&nav.height>0){
  if(nav.bottom>=vh-1&&nav.width>=vw*.8&&nav.height<vh*.5)maxY=Math.min(maxY,nav.top-h-margin);
  else if(nav.left<=1&&nav.height>=vh*.8&&nav.width<vw*.5)minX=Math.max(minX,nav.right+margin)}
 if(maxX<minX)maxX=minX;if(maxY<minY)maxY=minY;
 return{minX,maxX,minY,maxY}}

/* Fractions to pixels, always inside the bounds. */
export const place=(pos,b)=>({x:Math.round(b.minX+unit(pos.fx)*(b.maxX-b.minX)),y:Math.round(b.minY+unit(pos.fy)*(b.maxY-b.minY))});
/* Pixels to fractions. A fixed axis (no free room) maps to 1, the default corner. */
export const toFraction=(x,y,b)=>({fx:b.maxX>b.minX?unit((x-b.minX)/(b.maxX-b.minX)):1,fy:b.maxY>b.minY?unit((y-b.minY)/(b.maxY-b.minY)):1});
export const clampXY=(x,y,b)=>({x:Math.min(b.maxX,Math.max(b.minX,x)),y:Math.min(b.maxY,Math.max(b.minY,y))});
