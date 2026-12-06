const mk=(id,name,start,stages,extra={})=>({id,name,start,persons:4,rooms:2,tent:false,days:stages.map((s,i)=>({id:id+'d'+i,type:'ride',from:s[0],to:s[1],km:s[2],up:s[3],dn:s[4],sLat:s[5],sLng:s[6],eLat:s[7],eLng:s[8],acc:{status:i<2?'gebucht':'offen',name:i<2?'Gasthof '+s[1]:'',pp:i<2?45:null}})),todos:[],...extra});
module.exports={trips:[
 mk('alpen27','Transalp 2027','2027-07-10',[['Garmisch','Imst',78,1450,1200,47.49,11.09,47.24,10.74],['Imst','Nauders',72,1600,1100,47.24,10.74,46.89,10.50],['Nauders','Prad',58,900,1500,46.89,10.50,46.62,10.59],['Prad','Bormio',52,1900,1300,46.62,10.59,46.47,10.37],['Bormio','Tirano',40,500,1300,46.47,10.37,46.22,10.17]]),
 mk('elbe26','Elberadweg','2026-05-14',[['Dresden','Meißen',30,120,140,51.05,13.74,51.16,13.47],['Meißen','Torgau',68,200,230,51.16,13.47,51.56,13.0],['Torgau','Wittenberg',62,150,160,51.56,13.0,51.87,12.65]]),
 mk('kanaren','Gran Canaria Rundfahrt','2027-02-20',[['Las Palmas','Agaete',42,900,880,28.12,-15.43,28.10,-15.70],['Agaete','Mogán',58,1500,1490,28.10,-15.70,27.88,-15.72]])
],active:'alpen27'};
