# Déployer Salon Les Soeurettes sur Render

1. Décompressez l’archive et placez son contenu à la racine d’un dépôt GitHub. Le fichier `render.yaml` doit être à la racine.
2. Dans Render, ouvrez **New → Blueprint**, connectez ce dépôt et choisissez la branche voulue. Le Blueprint crée un **Web Service Node.js** avec un disque persistant monté à `/var/data`. Validez le coût affiché par Render.
3. Dans les variables d’environnement Render, renseignez les valeurs suivantes.

| Variable | Valeur |
| --- | --- |
| `ADMIN_PHONES` | Numéro autorisé à gérer le site au format `+212…`. Pour autoriser les deux sœurs, indiquez `+212665258789,+212665224020`. |
| `TWILIO_ACCOUNT_SID` | Account SID de votre compte Twilio. |
| `TWILIO_AUTH_TOKEN` | Auth Token Twilio. Saisissez-le uniquement dans Render. |
| `TWILIO_VERIFY_SERVICE_SID` | SID du service Twilio Verify utilisé pour envoyer et vérifier les codes SMS. |

Le Blueprint configure déjà `DATA_DIR=/var/data`. Le serveur utilise le port fourni par Render. Si vous créez le Web Service manuellement, utilisez `npm run build` comme commande de build et `npm start` comme commande de démarrage, puis ajoutez le disque et les variables ci-dessus. Utilisez Node.js 22.

Les appels téléphoniques utilisent les deux numéros affichés sur le site. La création de compte et la réinitialisation du mot de passe nécessitent Twilio Verify. Une fois les SMS activés, ouvrez **Mon compte** et inscrivez-vous avec un numéro autorisé pour accéder à la gestion.

Au premier démarrage, le site crée la base SQLite dans `/var/data/salon.sqlite`. Les comptes, rendez-vous, tarifs et réglages y sont conservés. Les médias ajoutés par l’administration sont stockés dans `/var/data/media`. Les photos et tarifs livrés dans le code sont inclus dans le dépôt. Les données créées dans l’ancien aperçu Sites nécessitent une migration séparée si vous souhaitez les récupérer.

Documentation officielle : [Blueprint Render](https://render.com/docs/blueprint-spec), [disque persistant](https://render.com/docs/disks) et [Twilio Verify](https://www.twilio.com/docs/verify/api/verification).
