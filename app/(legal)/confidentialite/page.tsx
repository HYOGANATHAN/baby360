import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Politique de confidentialité" };

const TODO = "[à compléter par l'éditeur avant toute mise en ligne]";

export default function PrivacyPage() {
  return (
    <>
      <h1>Politique de confidentialité</h1>
      <p className="rounded-xl bg-lavender/60 px-3 py-2.5">
        <strong>Version de démonstration.</strong> Cette page décrit le fonctionnement réel de l&apos;application. Elle n&apos;a pas été
        relue par un juriste ni par un délégué à la protection des données, et ne vaut pas attestation de conformité au RGPD. Les mentions
        entre crochets doivent être complétées avant toute ouverture au public.
      </p>

      <h2>Responsable du traitement</h2>
      <p>{TODO} : nom, adresse et moyen de contact de l&apos;éditeur.</p>

      <h2>Données traitées</h2>
      <ul>
        <li>Compte : adresse e-mail, prénom affiché, mot de passe (conservé chiffré par le service d&apos;authentification, jamais lisible).</li>
        <li>Foyer : nom du foyer, membres (8 au plus : rôle dans la famille et domaines autorisés), invitations (adresse invitée, rôle, droits proposés, dates). Chaque membre ne voit que les domaines qui lui sont ouverts (par exemple sans la santé).</li>
        <li>Bébé : prénom, date de naissance, sexe, mesures de naissance et de croissance, photo si vous en ajoutez une.</li>
        <li>Suivi : repas, tétées, sommeil, couches, bains, médicaments, températures et notes que vous saisissez.</li>
        <li>Santé : vaccins, traitements, allergies, notes et documents. Voir l&apos;avertissement ci-dessous.</li>
        <li>Organisation : stocks, liste de courses, budget et dépenses, calendrier, rappels, tâches, favoris.</li>
        <li>Journal des modifications : qui a modifié ou supprimé quoi, avec l&apos;ancienne valeur, visible par le foyer.</li>
      </ul>

      <h2>Données de santé</h2>
      <p>
        Les informations de santé d&apos;un enfant sont des données sensibles (article 9 du RGPD). Leur hébergement par un tiers impose en
        France un hébergeur certifié HDS. <strong>Cette condition n&apos;est pas remplie</strong> : n&apos;enregistrez ni information ni
        document médical réel. L&apos;application l&apos;indique à l&apos;inscription et sur chaque page santé.
      </p>

      <h2>Finalités et bases légales</h2>
      <ul>
        <li>Fournir le service demandé (suivi partagé entre les membres du foyer) : exécution du contrat (article 6.1.b).</li>
        <li>Sécuriser le service (journal des modifications, limitation des abus) : intérêt légitime (article 6.1.f).</li>
      </ul>
      <p>Aucune publicité, aucune revente de données, aucun outil de mesure d&apos;audience ni traceur tiers.</p>

      <h2>Destinataires</h2>
      <ul>
        <li>L&apos;autre parent du foyer, s&apos;il a accepté votre invitation.</li>
        <li>
          Les administrateurs du service, uniquement pour l&apos;assistance, la correction d&apos;une erreur ou une demande
          de suppression : chacune de leurs actions est enregistrée dans un journal.
        </li>
        <li>
          Les prestataires techniques qui hébergent l&apos;application et la base de données (Supabase, et l&apos;hébergeur du site) : {TODO}{" "}
          (noms, région d&apos;hébergement, garanties en cas de transfert hors de l&apos;Union européenne).
        </li>
      </ul>

      <h2>Recherche d&apos;un soin et position</h2>
      <p>
        La page « Trouver un soin » interroge un annuaire public (FINESS, Annuaire Santé) copié dans notre base : votre recherche
        n&apos;est envoyée à aucun tiers et n&apos;est pas enregistrée dans votre dossier. Le bouton « Autour de moi » demande votre
        position au navigateur seulement quand vous cliquez ; elle est arrondie à environ 1 km et n&apos;est pas conservée. Le lien
        « Voir sur la carte » ouvre OpenStreetMap avec l&apos;adresse du lieu de soins, pas la vôtre.
      </p>

      <h2>Cookies et stockage local</h2>
      <ul>
        <li>Cookies de session, nécessaires à la connexion.</li>
        <li>Un cookie « b360_bebe » qui retient le bébé affiché (un an).</li>
        <li>Pendant l&apos;acceptation d&apos;une invitation, le lien est gardé dans l&apos;onglet le temps de vous connecter, puis effacé.</li>
      </ul>
      <p>Ces éléments sont strictement nécessaires au service : ils ne demandent pas de consentement.</p>

      <h2>Durées de conservation</h2>
      <ul>
        <li>Données du compte et du foyer : tant que le compte existe ; effacées dès la suppression du compte.</li>
        <li>Journal des modifications : 13 mois (purge prévue par une fonction de la base, à planifier chez l&apos;hébergeur).</li>
        <li>Compteurs anti-abus : 24 heures au plus.</li>
        <li>Invitations : valables 7 jours.</li>
        <li>Sauvegardes de l&apos;hébergeur : {TODO}.</li>
      </ul>

      <h2>Vos droits</h2>
      <ul>
        <li>
          Accès et portabilité : <Link href="/parametres" className="font-semibold text-sage-strong hover:underline">Paramètres</Link> →
          « Télécharger mes données » (fichier JSON).
        </li>
        <li>Rectification : chaque information se modifie depuis sa page.</li>
        <li>
          Effacement : Paramètres → « Supprimer mon compte ». Si vous partagez le foyer, les données communes restent à l&apos;autre parent ;
          sinon tout le foyer est effacé, fichiers compris.
        </li>
        <li>Opposition, limitation, questions : {TODO} (adresse de contact).</li>
        <li>
          Réclamation : vous pouvez saisir la CNIL (<span className="font-medium">cnil.fr</span>).
        </li>
      </ul>

      <h2>Sécurité</h2>
      <p>
        Connexion chiffrée, cloisonnement de chaque foyer dans la base de données, fichiers privés ouverts par des liens valables 60
        secondes, journal des modifications. Le détail figure dans la documentation technique du projet.
      </p>
    </>
  );
}
