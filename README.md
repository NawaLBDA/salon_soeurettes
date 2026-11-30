# Salon Les Soeurettes sur Render

Le service web Render démarre par défaut en mode réservation par téléphone. Les boutons Réserver dirigent les clientes vers les deux numéros du salon. Le catalogue et les images sont livrés dans le dépôt.

## Hébergement gratuit

Dans Render, connectez le dépôt et la branche main. Pour un service créé manuellement, utilisez Node.js 22, npm run build en build et npm start au démarrage. Le fichier render.yaml fournit aussi un Blueprint gratuit. Aucun disque ni aucune variable d’environnement ne sont requis pour ce mode.

## Réservation en ligne avec stockage persistant

Pour activer ultérieurement les comptes, les réservations en ligne et l’administration, sélectionnez un service payant, montez un disque persistant sur /var/data, puis ajoutez les variables suivantes dans Render.

| Variable | Valeur |
| --- | --- |
| BOOKING_MODE | online |
| DATA_DIR | /var/data |
| ADMIN_PHONES | Numéros administrateurs séparés par des virgules. Pour les deux sœurs, utilisez +212665258789,+212665224020. |
| TWILIO_ACCOUNT_SID | Identifiant du compte Twilio |
| TWILIO_AUTH_TOKEN | Jeton secret à saisir dans Render |
| TWILIO_VERIFY_SERVICE_SID | Identifiant du service Twilio Verify |

Le mode en ligne utilise SQLite et stocke les médias sur le disque. Passer à PostgreSQL demandera une adaptation du serveur et une migration des éventuelles données existantes.

[Documentation Render sur les disques](https://render.com/docs/disks) · [Twilio Verify](https://www.twilio.com/docs/verify/api/verification)
