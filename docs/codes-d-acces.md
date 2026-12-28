# Codes d'accès des élèves et des parents

Chaque élève et chaque parent ouvre son compte seul, avec le code d'un coupon. L'administration n'a rien à valider.

## Utilisation

- **Imprimer** : menu « Codes d'accès ». Direction et censeur : toutes les classes, ou un niveau entier. Professeur principal : sa classe. Les coupons des élèves et ceux des parents sont sur des feuilles séparées.
- **Remettre** : les coupons des élèves en classe ; ceux des parents aux parents eux-mêmes. Un élève qui aurait le code parent pourrait ouvrir un compte de parent.
- **Ouvrir** : code QR du coupon, ou « J'ai un code du lycée » sur la page de connexion. Ensuite, l'élève se connecte avec son matricule, le parent avec son téléphone (ou leur e-mail s'ils en ont donné un).
- **Code perdu, mot de passe oublié** : « Nouveau code », par le professeur principal, ou par le parent pour son enfant (« Mes enfants »).
- **Deuxième enfant** : « Mes enfants », « Ajouter un enfant », avec le code parent de cet enfant.

## Règles

- Un code sert une seule fois. Un nouveau code annule l'ancien.
- Réimprimer redonne les mêmes codes ; ceux qui ont déjà un compte n'ont plus de coupon.
- Cinq erreurs bloquent le code pendant 15 minutes.
- Un code ne rouvre pas un compte fermé par le lycée, et ne marche que pour un élève inscrit cette année.
- Tout est noté au journal d'audit.

## Technique

- `lib/access-codes.ts`. Le code n'est pas enregistré : il est calculé à partir de `AUTH_SECRET` et du numéro de version. **Changer `AUTH_SECRET` annule tous les coupons déjà imprimés.**
- L'adresse du code QR porte le code après `#` : il n'arrive dans aucun journal de serveur.
- `User.email` peut être vide ; `User.phone` sert aux parents.
