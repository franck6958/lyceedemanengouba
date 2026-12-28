# Double authentification : mode d'emploi

En plus du mot de passe, le site demande un code à 6 chiffres donné par le téléphone. Elle est proposée à tout le personnel. Les élèves et les parents n'en ont pas.

## L'activer

1. Ouvrir **Mon compte**, carte **Double authentification**, puis **Activer**.
2. Donner son mot de passe, puis scanner le code QR avec Google Authenticator ou une application semblable.
3. Recopier le code à 6 chiffres.
4. **Noter les 10 codes de secours sur papier.** Ils ne sont affichés qu'une fois.

Les autres appareils connectés à ce compte sont déconnectés. Un rappel reste affiché sur l'accueil de la direction, du censeur, de l'intendant et du super administrateur tant qu'elle n'est pas activée.

## Téléphone perdu

| Situation | Que faire |
|---|---|
| Codes de secours disponibles | À la connexion : « Je n'ai pas mon téléphone », puis un code de secours. Ensuite, désactiver et réactiver avec le nouveau téléphone |
| Plus de codes de secours | Un super administrateur : **Utilisateurs & Rôles**, menu du compte, **Retirer la double authentification**. Vérifier d'abord l'identité de la personne |
| Le seul super administrateur est bloqué | `npx tsx --env-file=.env.local scripts/remove-second-factor.ts <email>` sur la base du site |

Avoir au moins deux super administrateurs évite la dernière situation.

## À savoir

- **Changer `AUTH_SECRET` rend toutes les doubles authentifications inutilisables**, codes de secours compris. Les désactiver avant, ou les retirer après avec le script.
- Un code ne sert qu'une fois. Cinq erreurs bloquent le compte 15 minutes.
- La connexion avec Google demande aussi le code.
- L'heure du téléphone doit être réglée automatiquement, sinon ses codes sont refusés.
- L'activation, le retrait et l'usage d'un code de secours sont inscrits au journal d'audit.
