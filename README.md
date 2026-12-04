# Salon Les Soeurettes sur Render

Le service web Render démarre par défaut en mode réservation par téléphone. Les boutons Réserver ouvrent le formulaire, puis proposent aux clientes d’envoyer leur demande sur WhatsApp. Le catalogue et les images sont livrés dans le dépôt.

## Hébergement gratuit

Dans Render, connectez le dépôt et la branche main. Pour un service créé manuellement, utilisez Node.js 22, npm ci && npm run build en build et npm start au démarrage. Le fichier render.yaml fournit aussi un Blueprint gratuit. Aucun disque ni aucune variable d’environnement ne sont requis pour ce mode.

## PostgreSQL sur Render gratuit

Créez une base dans Neon, copiez la chaîne de connexion PostgreSQL proposée dans le panneau Connect, puis ajoutez cette valeur comme secret DATABASE_URL dans Environment sur Render. Laissez les paramètres TLS fournis par Neon. Retirez BOOKING_MODE=phone ou remplacez-le par online. DATA_DIR est uniquement utilisé en mode SQLite. Déployez ensuite le dernier commit. Le serveur initialise les tables PostgreSQL au premier démarrage.

Pour créer un administrateur sans SMS, ajoutez ADMIN_PHONES et ADMIN_SETUP_CODE dans Render. Générez un code aléatoire de 24 caractères minimum et gardez-le privé. Ouvrez /compte?gestion=1, créez un compte avec e-mail, mot de passe, numéro autorisé et un nom contenant admina, puis retirez ADMIN_SETUP_CODE une fois les comptes du salon créés. La connexion suivante se fait par e-mail et mot de passe.

PostgreSQL conserve les comptes, réservations et réglages. Les photos et vidéos du dépôt restent disponibles. Les nouveaux médias du tableau de bord sont conservés dans PostgreSQL, avec une limite de 24 Mo par fichier et de 100 Mo au total. Les anciennes données SQLite ne sont pas importées automatiquement.

[Connexion Neon](https://neon.com/docs/connect/connect-from-any-app) · [Variables Render](https://render.com/docs/configure-environment-variables)

## Option SQLite avec disque persistant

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

En mode online, PostgreSQL ou SQLite avec disque persistant conserve les demandes. Les clientes sélectionnent plusieurs prestations et le salon les recontacte pour convenir du jour et de l’heure. Les comptes clientes facultatifs utilisent e-mail et mot de passe. Twilio reste réservé à la connexion des anciens comptes et à la vérification du téléphone administrateur.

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

Pour la création d’un compte administrateur via Twilio, ouvrez /compte?gestion=1&telephone=1. Le nom complet doit contenir le mot admina et le numéro doit être autorisé dans ADMIN_PHONES, puis vérifié par SMS.

### Compteur de demandes

Après connexion administrateur, Mon compte et le tableau de bord affichent le nombre de demandes en attente. Le compteur se met à jour pendant la consultation. Les clientes peuvent envoyer des demandes, sans accès à la liste. Les appels et WhatsApp directs restent en dehors du compteur. Pour recevoir aussi les nouvelles demandes du formulaire sur votre WhatsApp privé, renseignez WHATSAPP_RECIPIENTS dans Render avec les autres paramètres WhatsApp Business.

Sur Render gratuit, une configuration online sans DATABASE_URL ni disque accessible revient au formulaire WhatsApp. La variable DATA_DIR peut être retirée si vous utilisez PostgreSQL ou le mode WhatsApp.
