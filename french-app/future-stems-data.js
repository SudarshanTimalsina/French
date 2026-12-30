(function(root){
'use strict';
// The final r is part of the stem. All six endings are appended to it.
const raw=[
['être','ser','be','Core','à l’heure pour l’examen'],
['avoir','aur','have','Core','plus de temps'],
['aller','ir','go','Core','au travail'],
['faire','fer','do / make','Core','un effort'],
['pouvoir','pourr','be able to','Core','répondre à la question'],
['vouloir','voudr','want','Core','participer à cette activité'],
['devoir','devr','have to / owe','Core','prendre une décision'],
['savoir','saur','know','Core','comment réagir'],
['voir','verr','see','Core','les résultats'],
['venir','viendr','come','-venir','à la réunion'],
['tenir','tiendr','hold / keep','-tenir','compte de vos conseils'],
['recevoir','recevr','receive','-cevoir','une réponse'],
['envoyer','enverr','send','Core','un courriel'],
['falloir','faudr','be necessary','Impersonal','faire des efforts',true],
['pleuvoir','pleuvr','rain','Impersonal','demain',true],
['courir','courr','run','Double r','au parc'],
['mourir','mourr','die','Double r','de faim'],
['revenir','reviendr','come back','-venir','à la maison'],
['devenir','deviendr','become','-venir','un modèle pour les autres'],
['obtenir','obtiendr','obtain','-tenir','un meilleur résultat'],
['appartenir','appartiendr','belong','-tenir','à cette équipe'],
['valoir','vaudr','be worth','Core','mieux attendre',true],
['revoir','reverr','see again / review','Double r','les documents'],
['renvoyer','renverr','send back','Double r','le formulaire'],
['maintenir','maintiendr','maintain','-tenir','un bon équilibre'],
['soutenir','soutiendr','support','-tenir','ce projet'],
['retenir','retiendr','retain / remember','-tenir','cette information'],
['intervenir','interviendr','intervene','-venir','en cas de problème'],
['prévenir','préviendr','warn / notify','-venir','les responsables'],
['apercevoir','apercevr','catch sight of','-cevoir','la montagne'],
['décevoir','décevr','disappoint','-cevoir','les clients'],
['percevoir','percevr','perceive / receive','-cevoir','une différence'],
['parcourir','parcourr','travel through / browse','Double r','plusieurs kilomètres'],
['acquérir','acquerr','acquire','Double r','de nouvelles compétences'],
['conquérir','conquerr','win over / conquer','Double r','un nouveau public'],
['cueillir','cueiller','pick','-cueillir','des fruits'],
['accueillir','accueiller','welcome','-cueillir','les nouveaux étudiants'],
['recueillir','recueiller','collect','-cueillir','des informations'],
['acheter','achèter','buy','Spelling change','un billet'],
['appeler','appeller','call','Spelling change','un ami'],
['rappeler','rappeller','call back / remind','Spelling change','le service client'],
['jeter','jetter','throw away','Spelling change','les emballages'],
['rejeter','rejetter','reject','Spelling change','cette proposition'],
['lever','lèver','raise','Spelling change','la main'],
['mener','mèner','lead / carry out','Spelling change','une enquête'],
['amener','amèner','bring','Spelling change','un collègue'],
['emmener','emmèner','take along','Spelling change','les enfants au musée'],
['employer','emploier','use / employ','Spelling change','une autre méthode'],
['nettoyer','nettoier','clean','Spelling change','la cuisine'],
['essuyer','essuier','wipe','Spelling change','la table'],
];
const verbs=raw.map(([verb,stem,en,family,tail,impersonal],i)=>({verb,stem,en,family,tail,impersonal:!!impersonal,core:i<22||i===38||i===39||i===41}));
const subjects=['je','tu','il','nous','vous','ils'];
const future=['ai','as','a','ons','ez','ont'],conditional=['ais','ais','ait','ions','iez','aient'];
const endings={future,conditional};
function form(v,tense,p){return v.stem+endings[tense][p]}
function phrase(v,tense,p){const f=form(v,tense,p);const s=p===0&&/^[aeiouéèêàâîïôùûœ]/i.test(f)?"j’":subjects[p]+' ';return s+f+' '+v.tail.replace('prêt(e)','prêt'+(p>=3?'s':'')).replace('plus autonomes','plus autonome'+(p>=3?'s':''));}
const tidy=s=>String(s).normalize('NFC').toLowerCase().trim().replace(/[-–—]$/,'').trim().replace(/’/g,"'");
const normalize=s=>tidy(s).replace(/^(?:j'|je |tu |il |elle |on |nous |vous |ils |elles )/,'');
const api={verbs,subjects,endings,form,phrase,normalize};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FutureStems=Object.freeze(api);
})(typeof globalThis!=='undefined'?globalThis:this);
