(() => {
  "use strict";
  // Supplement the verified general-purpose bank for the oral drills.
  const regularER=(inf,en,singular=inf.slice(0,-2),future=inf)=>{
    const stem=inf.slice(0,-2), n=stem.endsWith("g")?stem+"e":stem.endsWith("c")?stem.slice(0,-1)+"ç":stem;
    const change=stem!==singular;
    return {inf,en,pp:stem+"é",aux:"avoir",pres:[singular+"e",singular+"es",singular+"e",n+"ons",stem+"ez",singular+"ent"],
      imp:n,impN:stem,fut:future,subj:[singular+"e",singular+"es",singular+"e",stem+"ions",stem+"iez",singular+"ent"],er:true,
      regular:!change&&stem===n};
  };
  const regularIR=(inf,en)=>{
    const r=inf.slice(0,-2);
    return {inf,en,aux:"avoir",pp:r+"i",pres:["is","is","it","issons","issez","issent"].map(x=>r+x),imp:r+"iss",impN:null,fut:inf,subj:["isse","isses","isse","issions","issiez","issent"].map(x=>r+x),er:false,regular:true};
  };
  const exact=(inf,en,pp,pres,imp,fut,subj,aux="avoir")=>({inf,en,pp,aux,pres:pres.split(" "),imp,impN:null,fut,subj:subj.split(" "),er:false,regular:false});
  const extra=[
    ...[
      ["visiter","to visit"],["préparer","to prepare"],["écouter","to listen"],["étudier","to study"],["décider","to decide"],["voyager","to travel"],["rencontrer","to meet"],["cuisiner","to cook"],["nager","to swim"],["compter","to count"],["habiller","to dress"],["laver","to wash"],["brosser","to brush"],["doucher","to shower"],["réveiller","to wake"],["coucher","to put to bed"],["amuser","to amuse"],["reposer","to let rest"],["déplacer","to move"],["dépêcher","to hurry"],["tromper","to deceive / mistake"],["occuper","to occupy"],
      ["réserver","to reserve"],["annuler","to cancel"],["partager","to share"],["gagner","to win / earn"],["continuer","to continue"],["arrêter","to stop"],["accepter","to accept"],["refuser","to refuse"],["proposer","to suggest"],["vérifier","to check"],["organiser","to organize"],["installer","to install"],["excuser","to excuse"],["remercier","to thank"],
      ["lever","to raise","lèv","lèver"],["promener","to take for a walk","promèn","promèner"],["appeler","to call","appell","appeller"],["ennuyer","to bore","ennui","ennuier"],["inquiéter","to worry","inquièt","inquiéter"],
      ["entrer","to enter"],["monter","to go up"],["retourner","to return"],["remonter","to go back up"]
    ].map(x=>regularER(...x)),
    ...[["remplir","to fill"],["grandir","to grow up"],["réfléchir","to think it over"],["obéir","to obey"],["agir","to act"],["réagir","to react"],["réunir","to bring together"]].map(x=>regularIR(...x)),
    exact("descendre","to go down","descendu","descends descends descend descendons descendez descendent","descend","descendr","descende descendes descende descendions descendiez descendent","être"),
    exact("naître","to be born","né","nais nais naît naissons naissez naissent","naiss","naîtr","naisse naisses naisse naissions naissiez naissent","être"),
    exact("mourir","to die","mort","meurs meurs meurt mourons mourez meurent","mour","mourr","meure meures meure mourions mouriez meurent","être"),
    exact("revenir","to come back","revenu","reviens reviens revient revenons revenez reviennent","reven","reviendr","revienne reviennes revienne revenions reveniez reviennent","être"),
    exact("dormir","to sleep","dormi","dors dors dort dormons dormez dorment","dorm","dormir","dorme dormes dorme dormions dormiez dorment"),
    exact("endormir","to put to sleep","endormi","endors endors endort endormons endormez endorment","endorm","endormir","endorme endormes endorme endormions endormiez endorment"),
    exact("courir","to run","couru","cours cours court courons courez courent","cour","courr","coure coures coure courions couriez courent"),
    exact("vendre","to sell","vendu","vends vends vend vendons vendez vendent","vend","vendr","vende vendes vende vendions vendiez vendent"),
    exact("découvrir","to discover","découvert","découvre découvres découvre découvrons découvrez découvrent","découvr","découvrir","découvre découvres découvre découvrions découvriez découvrent"),
    exact("souvenir","to remember","souvenu","souviens souviens souvient souvenons souvenez souviennent","souven","souviendr","souvienne souviennes souvienne souvenions souveniez souviennent","être"),
    exact("inscrire","to sign up / register","inscrit","inscris inscris inscrit inscrivons inscrivez inscrivent","inscriv","inscrir","inscrive inscrives inscrive inscrivions inscriviez inscrivent")
  ];
  const etreUses={
    aller:"à pied",venir:"chez sa sœur",arriver:"à l’heure",partir:"en avance",entrer:"dans la pièce",sortir:"du métro",monter:"au troisième étage",
    descendre:"du train",naître:"à Nantes",mourir:"à un âge avancé",tomber:"par terre",rester:"chez elle",retourner:"au bureau",
    rentrer:"à la maison",devenir:"architecte",revenir:"de voyage"
  };
  const avoirUses={entrer:"les données dans le formulaire",sortir:"les clés de son sac",monter:"les valises à l’étage",
    descendre:"la poussette à la cave",retourner:"la crêpe",rentrer:"les chaises avant la pluie",passer:"un examen",remonter:"la pente à vélo"};
  const extraEtre={passer:"par la gare",remonter:"dans sa chambre"};
  const reflex=[
    ["réveiller","to wake up","tôt"],["lever","to get up","à sept heures"],["coucher","to go to bed","avant minuit"],
    ["amuser","to have fun","à la fête"],["promener","to go for a walk","dans le parc"],["reposer","to rest","après le travail"],
    ["habiller","to get dressed","rapidement"],["laver","to wash oneself","avant le dîner"],["brosser","to brush","les dents","none"],
    ["doucher","to shower","après le sport"],["endormir","to fall asleep","sur le canapé"],["dépêcher","to hurry","pour prendre le bus"],
    ["déplacer","to get around","à vélo"],["tromper","to make a mistake","dans le calcul"],["occuper","to take care","des plantes"],
    ["inquiéter","to worry","pour son ami"],["ennuyer","to get bored","pendant le trajet"],["installer","to settle in","près de la fenêtre"],
    ["inscrire","to sign up","au cours de français"],["souvenir","to remember","de cette chanson"],["arrêter","to stop","devant la porte"],
    ["excuser","to apologize","pour le retard"],["rencontrer","to meet one another","devant la mairie"],
    ["parler","to talk to one another","après la réunion","none"],["écrire","to write to one another","pendant les vacances","none"],
    ["téléphoner","to call one another","hier soir","none"],
    ["préparer","to get ready","avant le départ"],["réunir","to get together","chez une amie"]
  ];
  const base=new Map([...TenseVerbs,...extra.filter(v=>!TenseVerbs.some(x=>x.inf===v.inf)),regularER("téléphoner","to telephone")].map(v=>[v.inf,v]));
  const vowel=/^[aeiouyàâäéèêëîïôöùûüœ]/iu;
  const selfName=inf=>(vowel.test(inf)?"s’":"se ")+inf;
  const verbs=[...base.values()].filter(v=>v.inf!=="souvenir");
  const reflexives=reflex.filter(([inf])=>base.has(inf)).map(([inf,en,context,agreement])=>({
    ...base.get(inf),display:selfName(inf),en,context,reflexive:true,agreement:agreement||"subject",aux:"être"
  }));
  const oralCompound=new Set(["passe-compose","plus-que-parfait","futur-anterieur","conditionnel-passe","subjonctif-passe","imperatif-passe","passe-anterieur","subjonctif-plus-que-parfait","gerondif-passe","infinitif-passe","participe-compose"]);
  const regularImper=(v,p)=>{
    const a={0:null,1:0,2:null,3:3,4:4,5:null}[p?.i];
    if(a==null||!v.er)return null;
    return v.pres[a];
  };
  function selfPron(i,following){
    const p=["me","te","se","nous","vous","se"][i];
    return /e$/.test(p)&&vowel.test(following)?p[0]+"’":p+" ";
  }
  const subj=new Set(["subjonctif-present","subjonctif-passe","subjonctif-imparfait","subjonctif-plus-que-parfait"]);
  const imp=new Set(["imperatif-present","imperatif-passe"]);
  function forms(id,v,p) {
    const C=window.FrenchTenses;
    if(!C)return [];
    const u=v.reflexive&&v.agreement==="none"&&p?{...p,g:[""]}:p;
    let result=C.variants(id,v,u).map(x=>x.full);
    if(id==="imperatif-present"&&!result.length&&regularImper(v,p)) result=[regularImper(v,p)];
    if(!v.reflexive)return result;
    if(id==="imperatif-passe")return [];
    if(id==="imperatif-present")return result.map(f=>f+"-"+({1:"toi",3:"nous",4:"vous"}[p.i]));
    if(id==="infinitif-present")return [v.display];
    if(id==="infinitif-passe")return result.map(f=>"s’"+f);
    if(id==="gerondif-passe")return result.map(f=>f.replace(/^en /,"en s’"));
    if(id==="participe-compose")return result.map(f=>"s’"+f);
    if(id==="gerondif")return result.map(f=>"en "+selfPron(2,f.slice(3))+f.slice(3));
    if(id==="participe-present")return result.map(f=>selfPron(2,f)+f);
    if(id==="participe-passe")return result; // The past participle alone has no reflexive pronoun.
    const person=p.tag;
    if(id==="futur-proche"||id==="passe-recent"){
      const a=base.get(id==="futur-proche"?"aller":"venir").pres[p.i];
      return [person+" "+a+(id==="passe-recent"?" de ":" ")+selfPron(p.i,v.inf)+v.inf];
    }
    return C.forms(id,v,u).map(f=>(subj.has(id)?(["il","elle","ils","elles"].includes(person)?"qu’":"que "):"")+person+" "+selfPron(p.i,f)+f);
  }
  window.TenseOralVerbs={verbs,base,reflexives,etreUses,avoirUses,extraEtre,oralCompound,forms,vowel,imp};
})();
