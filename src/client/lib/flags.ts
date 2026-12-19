// Only the flags the dataset actually uses are bundled (each as its own lazily
// loaded SVG file). Keep this list in sync with NATIONS in src/data/meta.ts —
// a unit test checks it.
const files = import.meta.glob(
  '/node_modules/flag-icons/flags/4x3/{ae,am,ar,at,au,ba,be,br,ca,ch,ci,cl,cm,cn,co,cz,de,dk,dz,ec,eg,es,fr,ga,gb-eng,gb-sct,gb-wls,ge,gh,gn,gr,hk,hr,hu,id,ie,in,it,jp,kr,li,lr,ma,ml,mx,ng,nl,no,nz,pl,pt,qa,ro,rs,ru,sa,se,si,sk,sn,th,tr,ua,us,uy}.svg',
  { eager: true, query: '?url', import: 'default' },
) as Record<string, string>;

export const FLAG_URLS: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace('.svg', ''), url]),
);
