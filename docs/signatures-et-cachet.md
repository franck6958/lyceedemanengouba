# Signatures et cachet du lycée

Validé par l'utilisateur le 28 décembre 2026.

## But

Sortir des documents déjà signés et tamponnés, sans repasser sur le papier, et sans que le cachet puisse être copié ou utilisé par n'importe qui.

## Choix retenu

- **Donner le droit d'utiliser le cachet** (retenu) : il s'imprime sur les documents de la personne autorisée, l'image ne lui est jamais donnée et le droit se retire à tout moment.
- Envoyer l'image (écarté) : elle servirait hors de l'application et ne pourrait plus être reprise.

## Qui peut quoi

| Personne | Cachet du lycée |
| --- | --- |
| Direction, super administrateur | Toujours |
| Censeur, secrétariat | Si la direction le leur confie |
| Enseignant | Si la direction le lui confie, et seulement pour la classe dont il est l'enseignant principal |
| Parents, élèves, inspecteurs | Jamais : la case reste vide |

Règles dans `lib/seal-rules.ts`. La direction confie ou retire le cachet dans **Établissement → Signature et cachet → Confier le cachet**. La personne est prévenue dans l'application.

Chacun enregistre sa propre signature et son cachet personnel dans **Mon profil → Ma signature**, en signant à l'écran ou avec une photo.

## Ce qui s'imprime

| Document | Contenu |
| --- | --- |
| Bulletin | Signature de chaque enseignant, si l'élève a une note dans sa matière ; cachet au visa |
| Certificat de scolarité | Signature du proviseur et cachet |
| Carte scolaire (PDF) | Cachet sur le coin de la photo |
| Cahier de textes | Signature et cachet personnel de l'enseignant et du censeur |
| Tableau d'honneur | Inchangé : signature du proviseur et cachet, pour tous |

Un document est toujours fabriqué au moment où on l'ouvre : il porte la signature enregistrée ce jour-là. Changer ou supprimer une signature change donc aussi les anciens documents que l'on ressort.

## Suivi

Chaque utilisation du cachet est notée dans le journal d'audit (`use_seal`), comme les droits donnés et retirés (`grant_seal`, `withdraw_seal`).

## À la fusion avec l'intendance

Cette branche ne connaît ni l'intendant ni les comptes fermés. L'intendant apparaîtra de lui-même dans la liste ; ajouter les comptes fermés (`disabledAt`) aux personnes à ne pas proposer.
