(() => {
  "use strict";
  const reading=[
    ["Find the deadline","La bibliothèque réouvrira mardi. Jusqu’à lundi soir, vous pouvez déposer vos livres dans la boîte située à côté de l’entrée principale.","Que peut-on faire lundi ?","Entrer dans la bibliothèque","Rendre un livre sans entrer","Emprunter un livre dans la boîte",1,"Jusqu’à lundi soir applies to the return box. Réouvrira mardi means the building itself is still closed."],
    ["Follow a condition","Votre inscription à l’atelier doit être confirmée avant vendredi. Si le cours n’atteint pas huit participants, il sera reporté et votre place sera automatiquement réservée pour la nouvelle date.","Que se passe-t-il s’il y a seulement six inscrits ?","L’atelier change de date et votre place est conservée.","Vous devez vous inscrire une seconde fois.","L’atelier a lieu vendredi.",0,"Si introduces the condition. Reporté means postponed, while automatiquement réservée means no second registration."],
    ["Separate the author’s view","On présente souvent la semaine de quatre jours comme la solution idéale. Pour ma part, je la trouve intéressante, à condition que les équipes ne soient pas contraintes d’accélérer au point de sacrifier la qualité de leur travail.","Quel jugement l’auteur porte-t-il sur la semaine de quatre jours ?","Elle réduit forcément la qualité du travail.","Elle convient à toutes les équipes sans exception.","Elle peut être utile si la qualité du travail est préservée.",2,"Pour ma part marks the author’s view. À condition que introduces a qualification, so a categorical answer goes too far."],
    ["Infer the announcement’s purpose","Depuis le mois dernier, le marché de quartier attire moins de monde le mercredi. Les commerçants ont donc décidé de rester ouverts jusqu’à 20 heures ce jour-là, pour permettre aux habitants de venir après le travail.","Pourquoi les commerçants ferment-ils plus tard le mercredi ?","Pour accueillir les clients dès le matin.","Pour permettre aux habitants de faire leurs achats après le travail.","Pour déplacer le marché à un autre jour.",1,"Pour permettre gives the purpose. The lower attendance explains the decision, but the question asks what the change is meant to achieve."],
    ["Track a concession","Certes, réparer un appareil coûte parfois presque aussi cher que de le remplacer. Pourtant, en prolongeant sa durée de vie, on limite la quantité de déchets et la demande de nouvelles matières premières.","Quelle est l’idée principale du passage ?","La réparation peut rester préférable pour l’environnement malgré son coût.","Les appareils réparés sont toujours moins chers.","La réparation utilise davantage de matières premières.",0,"Certes introduces the point the writer concedes. The main claim follows pourtant."],
    ["Read the adjustment exactly","Les abonnés bénéficient d’une réduction de 20 % sur les ateliers réservés en ligne. Cette offre ne concerne ni les cours particuliers ni les inscriptions réglées sur place.","Qui peut utiliser la réduction ?","Un abonné qui règle son atelier à l’accueil.","Un abonné qui réserve un atelier sur le site.","Une personne sans abonnement qui réserve en ligne.",1,"You need both conditions: an abonnement and an online workshop reservation. Ni… ni excludes payment on site and private lessons."]
  ];
  const listening=[
    ["Hear the final correction","Votre train pour Québec, annoncé voie trois, partira finalement voie cinq. L’heure de départ ne change pas.","Où doit-on attendre le train ?","Voie trois","Voie cinq","Le quai n’est pas annoncé.",1,"Finalement signals the correction. The first platform is superseded; only the departure time stays the same."],
    ["Identify what the speaker wants","Bonjour Madame, j’ai bien reçu votre facture, mais j’ai déjà réglé la somme mardi. Pourriez-vous vérifier le paiement et me confirmer que tout est en ordre ?","Que demande la personne ?","Un nouveau devis","Un délai de paiement","Une vérification du paiement",2,"J’ai déjà réglé indicates that payment is complete. Vérifier and confirmer carry the request."],
    ["Contrast the destination and the stop","Tu peux prendre le bus jusqu’à l’hôtel de ville, mais ce soir la ligne ne va pas jusqu’au cinéma. Descends à l’hôtel de ville et marche cinq minutes le long du parc.","Où faut-il descendre du bus ?","À l’hôtel de ville","Devant le cinéma","À la sortie du parc",0,"Listen for the instruction descends. Le cinéma is the goal, not the bus stop."],
    ["Follow an indirect refusal","On pourrait se retrouver vers dix heures ? Ah, à dix heures, je suis encore en réunion. Par contre, onze heures, ça me conviendrait très bien.","Quelle heure convient à la deuxième personne ?","Dix heures","Onze heures","Aucune des deux",1,"The meeting rules out ten. Par contre introduces the alternative, followed by ça me conviendrait."],
    ["Distinguish today from tomorrow","Si vous avez déjà votre carte, le centre sportif reste ouvert ce soir. En revanche, pour les nouveaux abonnements, l’accueil ne rouvrira que demain matin.","Quand peut-on prendre un nouvel abonnement ?","Ce soir, avec une carte.","Demain matin.","Le centre a suspendu les abonnements.",1,"The opening tonight applies to current cardholders. The contrast and ne… que identify the time for new memberships."],
    ["Catch the quantity that changed","Je vous avais demandé douze chaises, mais finalement nous serons seulement huit. Gardez les deux grandes tables, s’il vous plaît.","Combien de chaises faut-il prévoir ?","Deux","Douze","Huit",2,"The request is revised after finalement. The two items left unchanged are the tables, not the chairs."]
  ];
  function add(tag,value){const e=document.createElement(tag);if(value)e.textContent=value;return e}
  window.tcfComprehensionSamples=function(mode){
    const box=add("details"); box.className="tcf-mini-workshop";
    box.append(add("summary","Worked practice · "+(mode==="listening"?listening.length:reading.length)+" examples"),add("p",mode==="listening"?"These original mini-exercises use a synthetic French voice if one is available. They are separate from the numbered listening recordings.":"Try each original mini-exercise, then check the clue that supports the answer."));
    for(const [title,source,question,...answers] of (mode==="listening"?listening:reading)){
      const [a,b,c,correct,why]=answers, card=add("details"), text=add("blockquote",source);
      text.lang="fr";card.append(add("summary",title));
      if(mode==="listening"){
        const play=add("button","Play example");play.type="button";play.className="btn sm";
        const status=add("p");status.setAttribute("role","status");
        play.addEventListener("click",()=>{
          if(!("speechSynthesis" in window)){status.textContent="Playback isn’t supported. You can open the transcript below.";return;}
          const voice=speechSynthesis.getVoices().find(v=>/^fr(?:-|_)/i.test(v.lang));
          if(!voice){status.textContent="No French voice is available. Open the transcript below.";return;}
          const speech=new SpeechSynthesisUtterance(source);speech.lang="fr-FR";speech.voice=voice;speech.rate=.9;
          speech.onerror=()=>{status.textContent="Couldn’t play this example. Open the transcript below."};
          speechSynthesis.cancel();speechSynthesis.speak(speech);
        });
        const tr=add("details");tr.append(add("summary","Show transcript"),text);card.append(play,status,tr);
      }else card.append(text);
      const ask=add("strong",question);ask.lang="fr";card.append(ask);
      const ol=add("ol");ol.type="A";ol.lang="fr";[a,b,c].forEach(x=>ol.append(add("li",x)));card.append(ol);
      const solution=add("details");solution.append(add("summary","Show answer and explanation"),add("p","Answer: "+["A","B","C"][correct]+". "+why));card.append(solution);box.append(card);
    }
    return box;
  };
})();
