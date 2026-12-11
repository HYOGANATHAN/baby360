import type { Metadata } from "next";

export const metadata: Metadata = { title: "Mentions légales" };

const TODO = "[à compléter avant toute mise en ligne]";

export default function LegalNoticePage() {
  return (
    <>
      <h1>Mentions légales</h1>
      <p className="rounded-xl bg-lavender/60 px-3 py-2.5">
        <strong>Version de démonstration.</strong> Les informations entre crochets sont obligatoires pour un site ouvert au public et
        doivent être renseignées par l&apos;éditeur.
      </p>
      <h2>Éditeur</h2>
      <p>{TODO} : nom ou raison sociale, adresse, contact, numéro d&apos;immatriculation le cas échéant.</p>
      <h2>Directeur de la publication</h2>
      <p>{TODO}</p>
      <h2>Hébergement</h2>
      <p>{TODO} : nom, adresse et téléphone de l&apos;hébergeur du site et de la base de données.</p>
      <h2>Avertissement</h2>
      <p>
        Baby 360 aide à organiser le quotidien. Il ne remplace ni le carnet de santé, ni l&apos;avis d&apos;un médecin, d&apos;une
        sage-femme ou de la PMI. Les prix et promotions du comparateur sont des exemples fictifs dans cette version.
      </p>
    </>
  );
}
