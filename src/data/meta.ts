import type { Competition, Nation } from '../shared/types.ts';

// Manager pools for the "Worked with <manager>" category of Who is he?
// Format: id | Name | nation | player ids (club spells only)
export const MANAGERS = `
guardiola|Pep Guardiola|es|messi,xavi,iniesta,busquets,pique,puyol,henry,eto-o,ibrahimovic,david-villa,pedro,mascherano,alexis,fabregas,bojan,lewandowski,muller,neuer,robben,ribery,lahm,schweinsteiger,xabi-alonso,gotze,kroos,mandzukic,kimmich,alaba,coman,vidal,aguero,david-silva,de-bruyne,sterling,sane,kompany,yaya-toure,walker,stones,ederson,gabriel-jesus,mahrez,foden,rodri,ruben-dias,cancelo,bernardo,gundogan,grealish,haaland,julian-alvarez,gvardiol,kovacic,doku,ake,zinchenko,laporte,palmer,marmoush,reijnders,cherki,donnarumma
ferguson|Sir Alex Ferguson|gb-sct|cantona,roy-keane,giggs,scholes,beckham,gary-neville,schmeichel,van-der-sar,ferdinand,vidic,evra,rooney,cristiano,tevez,van-nistelrooy,van-persie,park-ji-sung,owen,solskjaer,stam,forlan,veron,chicharito,nani,welbeck,larsson,barthez,kagawa,pique,pogba
mourinho|José Mourinho|pt|drogba,lampard,terry,cech,makelele,essien,ricardo-carvalho,ashley-cole,robben,shevchenko,ballack,crespo,hazard,fabregas,matic,courtois,ivanovic,salah,de-bruyne,torres,eto-o,oscar,schurrle,zanetti,sneijder,ibrahimovic,quaresma,arnautovic,cristiano,ramos,casillas,kaka,higuain,benzema,di-maria,ozil,modric,xabi-alonso,pepe,marcelo,khedira,varane,morata,pogba,rashford,lingard,mata,lukaku,mkhitaryan,alexis,shaw,dalot,mctominay,fred,kane,son,bale,dele,lloris,dybala,pellegrini,el-shaarawy,paredes,tadic,deco
klopp|Jürgen Klopp|de|salah,mane,firmino,van-dijk,alisson,henderson,milner,robertson,trent,fabinho,coutinho,sturridge,lallana,origi,wijnaldum,emre-can,benteke,minamino,mac-allister,szoboszlai,gakpo,luis-diaz,darwin,konate,endo,gravenberch,curtis-jones,lewandowski,gotze,reus,hummels,kagawa,aubameyang,gundogan,mkhitaryan,perisic
ancelotti|Carlo Ancelotti|it|maldini,pirlo,kaka,shevchenko,seedorf,gattuso,nesta,inzaghi,cafu,crespo,rui-costa,ronaldo-r9,beckham,ibrahimovic,thiago-silva,lucas-moura,drogba,lampard,terry,cech,anelka,essien,ashley-cole,ramos,cristiano,bale,benzema,modric,xabi-alonso,casillas,di-maria,isco,kroos,james,morata,varane,pepe,khedira,chicharito,marcelo,casemiro,lewandowski,muller,neuer,kimmich,robben,ribery,lahm,hummels,alaba,vidal,coman,koulibaly,mertens,lozano,fabian-ruiz,zielinski,di-lorenzo,llorente,richarlison,calvert-lewin,digne,vinicius,rodrygo,valverde,bellingham,mbappe,courtois,rudiger,militao,camavinga,tchouameni,carvajal,hazard,joselu,arda-guler,brahim,ceballos,lucas-vazquez,ferland-mendy
wenger|Arsène Wenger|fr|henry,bergkamp,vieira,pires,adams,campbell,ashley-cole,anelka,overmars,kanu,kolo-toure,fabregas,van-persie,ozil,alexis,ramsey,walcott,szczesny,giroud,lacazette,aubameyang,mertesacker,cazorla,gnabry,xhaka,mkhitaryan,welbeck,emi-martinez,iwobi
simeone|Diego Simeone|ar|griezmann,torres,godin,oblak,koke,falcao,courtois,david-villa,morata,suarez,joao-felix,de-paul,julian-alvarez,llorente-marcos,correa,trippier,witsel,lucas-hernandez,gallagher,depay,mandzukic,gimenez,le-normand,baena,cunha
conte|Antonio Conte|it|pirlo,buffon,chiellini,bonucci,vidal,pogba,tevez,hazard,kante,matic,fabregas,pedro,batshuayi,courtois,rudiger,christensen,giroud,morata,ivanovic,terry,loftus-cheek,lukaku,lautaro,barella,hakimi,eriksen,alexis,perisic,bastoni,kane,son,kulusevski,romero,richarlison,bentancur,lloris,hojbjerg,porro,mctominay,di-lorenzo,anguissa,kvaratskhelia,neres,politano,lobotka,de-bruyne,hojlund,noa-lang
luis-enrique|Luis Enrique|es|messi,neymar,suarez,iniesta,xavi,busquets,pique,jordi-alba,rakitic,mascherano,ter-stegen,pedro,digne,totti,bojan,mbappe,dembele,hakimi,marquinhos,vitinha,kvaratskhelia,donnarumma,doue,barcola,nuno-mendes,fabian-ruiz,goncalo-ramos,lee-kang-in,zaire-emery,joao-neves,lucas-hernandez,kolo-muani
flick|Hansi Flick|de|lewandowski,muller,neuer,kimmich,davies,gnabry,coman,sane,goretzka,alaba,pavard,lucas-hernandez,perisic,coutinho,musiala,yamal,pedri,raphinha,gavi,de-jong,kounde,cubarsi,balde,olmo,ferran-torres,fermin,szczesny,ter-stegen,araujo,christensen,rashford
arteta|Mikel Arteta|es|saka,odegaard,rice,saliba,gabriel,gabriel-jesus,martinelli,havertz,trossard,ben-white,raya,zinchenko,aubameyang,lacazette,ozil,xhaka,tomiyasu,timber,merino,calafiori,gyokeres,zubimendi,madueke,eze,sterling,ceballos,emi-martinez
alonso|Xabi Alonso|es|wirtz,xhaka,grimaldo,frimpong,schick,tah,mbappe,vinicius,bellingham,valverde,rodrygo,courtois,militao,rudiger,alaba,trent,huijsen,arda-guler,brahim,camavinga,tchouameni,carvajal,ceballos,ferland-mendy
`;

export const COMPETITIONS: Competition[] = [
  { id: 'ucl', name: 'UEFA Champions League', short: 'UCL', colors: ['#0b1a4d', '#d9e1ff'] },
  { id: 'wc', name: 'FIFA World Cup', short: 'World Cup', colors: ['#7a1230', '#e8c36a'] },
  { id: 'euro', name: 'UEFA European Championship', short: 'EURO', colors: ['#0d3fb8', '#ffffff'] },
  { id: 'copa', name: 'Copa América', short: 'Copa América', colors: ['#00205b', '#e7b400'] },
  { id: 'pl', name: 'Premier League', short: 'Premier League', colors: ['#38003c', '#00ff85'] },
  { id: 'laliga', name: 'La Liga', short: 'LaLiga', colors: ['#ff4b44', '#ffffff'] },
  { id: 'bundesliga', name: 'Bundesliga', short: 'Bundesliga', colors: ['#d20515', '#ffffff'] },
  { id: 'serie-a', name: 'Serie A', short: 'Serie A', colors: ['#024494', '#ffffff'] },
  { id: 'eredivisie', name: 'Eredivisie', short: 'Eredivisie', colors: ['#ff6200', '#ffffff'] },
  { id: 'fa-cup', name: 'FA Cup', short: 'FA Cup', colors: ['#1b4ba0', '#ffffff'] },
  { id: 'copa-del-rey', name: 'Copa del Rey', short: 'Copa del Rey', colors: ['#a6192e', '#f1c400'] },
  { id: 'wc-qual', name: 'World Cup Qualifier', short: 'WC Qualifier', colors: ['#2b2d42', '#e8c36a'] },
  { id: 'friendly', name: 'International Friendly', short: 'Friendly', colors: ['#2f3e46', '#cad2c5'] },
];

export const NATIONS: Nation[] = [
  ['am', 'Armenia'], ['ar', 'Argentina'], ['at', 'Austria'], ['au', 'Australia'], ['ba', 'Bosnia and Herzegovina'],
  ['be', 'Belgium'], ['br', 'Brazil'], ['ca', 'Canada'], ['ch', 'Switzerland'], ['ci', 'Ivory Coast'],
  ['cl', 'Chile'], ['cm', 'Cameroon'], ['cn', 'China'], ['co', 'Colombia'], ['cz', 'Czechia'], ['de', 'Germany'],
  ['dk', 'Denmark'], ['dz', 'Algeria'], ['ec', 'Ecuador'], ['eg', 'Egypt'], ['es', 'Spain'], ['fr', 'France'],
  ['ga', 'Gabon'], ['gb-eng', 'England'], ['gb-sct', 'Scotland'], ['gb-wls', 'Wales'], ['ge', 'Georgia'],
  ['gh', 'Ghana'], ['gn', 'Guinea'], ['gr', 'Greece'], ['hk', 'Hong Kong'], ['hr', 'Croatia'], ['hu', 'Hungary'],
  ['id', 'Indonesia'], ['ie', 'Ireland'], ['in', 'India'], ['it', 'Italy'], ['jp', 'Japan'], ['kr', 'South Korea'],
  ['li', 'Liechtenstein'], ['lr', 'Liberia'], ['ma', 'Morocco'], ['ml', 'Mali'], ['mx', 'Mexico'],
  ['ng', 'Nigeria'], ['nl', 'Netherlands'], ['no', 'Norway'], ['nz', 'New Zealand'], ['pl', 'Poland'],
  ['pt', 'Portugal'], ['qa', 'Qatar'], ['ro', 'Romania'], ['rs', 'Serbia'], ['ru', 'Russia'], ['sa', 'Saudi Arabia'],
  ['se', 'Sweden'], ['si', 'Slovenia'], ['sk', 'Slovakia'], ['sn', 'Senegal'], ['th', 'Thailand'], ['tr', 'Türkiye'],
  ['ae', 'United Arab Emirates'], ['ua', 'Ukraine'], ['us', 'United States'], ['uy', 'Uruguay'],
].map(([code, name]) => ({ code, name }));
