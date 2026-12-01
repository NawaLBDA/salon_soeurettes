# Salon Les Soeurettes sur Render

Le service web Render démarre par défaut en mode réservation par téléphone. Les boutons Réserver ouvrent le formulaire, puis proposent aux clientes d’envoyer leur demande sur WhatsApp. Le catalogue et les images sont livrés dans le dépôt.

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

## Réservation et notifications WhatsApp

En mode gratuit, le formulaire prépare un message WhatsApp que la cliente envoie à une des sœurs. Mon compte permet de garder les coordonnées sur cet appareil. Le salon fixe le rendez-vous en répondant.

En mode online, le disque persistant conserve les demandes. Les clientes sélectionnent plusieurs prestations et le salon les recontacte pour convenir du jour et de l’heure. Les comptes clientes facultatifs utilisent e-mail et mot de passe. Twilio reste réservé à la connexion des anciens comptes et à la vérification du téléphone administrateur.

Pour les notifications automatiques en mode online, configurez un expéditeur WhatsApp Business Cloud API et un modèle approuvé avec six variables dans cet ordre : nom, téléphone, prestation, date, heure, options. Les champs date et heure contiennent À convenir. Les destinataires doivent accepter ces notifications.

| Variable Render | Valeur |
| --- | --- |
| WHATSAPP_TOKEN | Jeton professionnel Meta |
| WHATSAPP_PHONE_ID | Identifiant du numéro expéditeur |
| WHATSAPP_GRAPH_VERSION | Version Graph activée, au format vXX.0 |
| WHATSAPP_TEMPLATE | Nom du modèle approuvé |
| WHATSAPP_TEMPLATE_LANGUAGE | Langue du modèle, fr par défaut |
| WHATSAPP_RECIPIENTS | Numéros séparés par des virgules. Les deux numéros du salon sont utilisés par défaut. |

Une erreur de livraison apparaît dans les journaux Render. La demande reste consultable dans la gestion des réservations.

Pour créer un nouveau compte administrateur, ouvrez /compte?gestion=1. Le nom complet doit contenir le mot admina et le numéro doit être autorisé dans ADMIN_PHONES, puis vérifié par SMS.
