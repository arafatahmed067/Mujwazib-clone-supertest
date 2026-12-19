/* A module: {id, requires?:[ids], stores?:[names], enabled?, view?(ctx), init?(), dispose?()} */
export function createRegistry(list,stores=['settings','prayers']){
 const on=new Map();
 for(const m of list){if(m.enabled===false||on.has(m.id))continue;
  if((m.requires??[]).every(d=>on.has(d))&&(m.stores??[]).every(s=>stores.includes(s)))on.set(m.id,m)}
 const drop=id=>{on.delete(id);for(const m of[...on.values()])if(m.requires?.includes(id))drop(m.id)};
 return{view:id=>on.get(id)?.view,
  areas:()=>[...on.values()].filter(m=>m.area).map(m=>m.id),
  async start(){for(const m of[...on.values()]){if(!on.has(m.id))continue;try{await m.init?.()}catch(e){console.warn(m.id,e);drop(m.id)}}},
  async stop(id){const m=on.get(id);drop(id);await m?.dispose?.()}}}
