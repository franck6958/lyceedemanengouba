# Présence des enseignants : mode d'emploi

## Le déroulement d'une absence

| Moment | Ce qui se passe |
|---|---|
| De 10 min avant le cours | L'enseignant scanne le code QR de la salle. Statut : Présent, ou En retard après 5 min. |
| 15 min après le début, sans pointage | « Absence à confirmer ». L'administration et la surveillance sont alertées. |
| La surveillance vérifie | Absent, Présent ou En retard. Si l'absence est confirmée, l'enseignant reçoit le message. |
| 10 min après l'alerte, sans réponse | Le message part tout seul. Il dit seulement qu'aucun pointage n'a été reçu. |
| 24 h plus tard | Rappel. |
| 48 h plus tard | « Non justifiée ». L'administration est informée. |

Tous ces délais se changent dans **Présence des enseignants > Réglages**. Les 24 h et 48 h ne courent pas les samedis, dimanches et congés.

Il n'y a pas d'alerte pour les congés, les examens de la classe, les cours annulés ou déplacés et les absences déjà acceptées.

## Qui fait quoi

| Rôle dans l'application | Droits |
|---|---|
| Direction, super administrateur | Tout : tableau du jour, justificatifs, rapports, réglages |
| Censeur / Surveillant général | Tableau du jour : confirmer, corriger, annuler ou déplacer un cours. Ne voit ni les motifs, ni les preuves, ni les rapports |
| Enseignant | Pointer, annoncer une absence, envoyer un justificatif, voir son propre dossier |

Personne ne peut décider pour son propre cours ni répondre à sa propre demande.

## Mise en service

1. **Tâche planifiée.** Définir `CRON_SECRET` sur l'hébergeur (sans lui, tous les appels sont refusés, y compris les rappels de frais du matin), puis faire appeler chaque minute `https://<site>/api/cron/teacher-attendance` avec l'en-tête `Authorization: Bearer <CRON_SECRET>`. L'offre gratuite de Vercel ne permet qu'un passage par jour : utiliser un service de tâches planifiées externe, ou l'offre Pro. Sans cette tâche, les alertes ne partent que lorsqu'un membre du personnel a l'application ouverte.
2. **SMS.** Renseigner `SMS_GATEWAY_URL` et `SMS_GATEWAY_API_KEY`. Sans fournisseur, les messages n'arrivent que dans l'application.
3. **Fiches du personnel.** Compléter le téléphone, la civilité et le compte de chaque enseignant. La rubrique « À compléter » des réglages donne la liste.
4. **Salles.** Ajouter les salles de l'emploi du temps, imprimer les codes et les afficher à l'intérieur des salles.
5. **Position du lycée.** Au milieu du lycée, avec un téléphone : « Utiliser ma position ». Le rayon accepté est de 200 m au départ.
6. **Essai.** Choisir « Essai » pendant une à deux semaines. Tout est enregistré, mais rien n'est envoyé aux enseignants. Passer ensuite à « Activé ».
7. **Quelques enseignants d'abord.** « Enseignants suivis » limite le module à ceux que vous choisissez : les autres ne pointent pas et ne reçoivent rien. Pour des comptes de test, voir `scripts/test-teachers.ts`.

## Contre le pointage à distance

- Au-delà du rayon, le pointage est refusé.
- Position inconnue, code d'une autre salle, nouveau téléphone, téléphone déjà utilisé par un autre enseignant ou horloge fausse : le pointage est compté, mais apparaît dans « Pointages à vérifier ».
- Un code photographié ou volé se remplace dans les réglages ; l'ancien cesse de fonctionner.

**Limite.** Le GPS prouve la présence dans le lycée, pas dans la salle, et un téléphone trafiqué peut mentir sur sa position. Le passage de la surveillance reste utile.

## Sans réseau

L'enseignant doit avoir ouvert une fois la page de pointage avec du réseau sur son téléphone. Ensuite, le pointage est gardé avec son heure et part dès que le réseau revient et que l'application est ouverte. S'il arrive après une alerte, le statut est corrigé et les personnes prévenues reçoivent la correction. Au-delà de trois jours, il est refusé.

## Données

Les preuves ne s'ouvrent que par leur auteur et la direction ; chaque ouverture par la direction est notée. Toutes les actions sont enregistrées dans le journal. La durée de conservation des preuves reste à fixer par l'établissement : rien n'est supprimé automatiquement.

## WhatsApp

L'envoi automatique demande un compte WhatsApp Business API, non prévu ici. Dans le tableau du jour, le menu d'une absence confirmée ouvre WhatsApp avec le message déjà écrit.
