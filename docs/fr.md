# AfterShip

Suivez dans Gladys les colis de tous vos transporteurs (La Poste, Colissimo, Chronopost, DHL, UPS, Amazon… plus de 1 100 transporteurs) grâce à [AfterShip](https://www.aftership.com). L'intégration lit les envois de votre compte AfterShip, compte ceux qui ne sont pas encore livrés, déclenche vos scènes quand un colis change de statut et affiche vos envois en cours sur le tableau de bord.

## Prérequis

- Un compte AfterShip dont l'abonnement inclut l'**API Tracking** (abonnement Pro ou supérieur : AfterShip l'a retirée des offres gratuite et Essentials).
- Une clé d'API : dans l'administration AfterShip, ouvrez **Settings > API keys** et créez une clé.

AfterShip est un service en ligne : l'intégration a besoin d'Internet et fonctionne dans tous les pays.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **AfterShip** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Dans l'onglet **Configuration** de l'intégration :

- **Clé d'API** : collez la clé créée dans AfterShip.
- **Intervalle de rafraîchissement** : fréquence de lecture des envois, en secondes (900 par défaut, soit 15 minutes ; de 5 minutes à 1 heure).

Enregistrez, puis cliquez sur **Tester la connexion** : le nombre d'envois du compte s'affiche sous le bouton. Deux autres boutons permettent de **suivre un envoi** (numéro de suivi, nom facultatif, code transporteur facultatif : AfterShip le détecte s'il est vide) et de **ne plus suivre un envoi**.

## Appareil

Dans l'onglet **Découverte**, ajoutez l'appareil **AfterShip**. Il porte :

- **Envois non livrés** : le nombre d'envois qui ne sont pas au statut « Livré » (comme le capteur de Home Assistant), avec historique ;
- un compteur par statut : en attente, info reçue, en transit, en livraison, à retirer, échec de livraison, incident, expiré, livré ;
- **Dernière étape** : un texte qui décrit l'envoi mis à jour le plus récemment.

## Scènes et tableaux de bord

**Déclencheurs** (carte « AfterShip » de l'éditeur de scènes) :

- **Statut d'un envoi modifié** : un envoi passe à un nouveau statut. Filtrez par statut (par exemple « En livraison » ou « À retirer ») et, si besoin, par numéro de suivi. Variables : nom de l'envoi, numéro, transporteur, statut, statut précédent, message du transporteur, livraison prévue, lien de suivi.
- **Nouvelle étape d'un envoi** : le transporteur enregistre une nouvelle étape. Mêmes filtres ; variables en plus : lieu et heure de l'étape.

Un envoi ajouté ne déclenche rien : seuls les changements des envois déjà connus comptent. Un changement survenu pendant un redémarrage est bien signalé au rafraîchissement suivant.

**Actions** :

- **Suivre un envoi** : ajoute un numéro de suivi ; renvoie l'identifiant AfterShip, le transporteur et le statut. Un numéro déjà suivi n'est pas une erreur.
- **Ne plus suivre un envoi** : retire un numéro ; renvoie le nombre d'envois retirés (0 si aucun).
- **Actualiser les envois** : lit le compte tout de suite ; renvoie le nombre d'envois non livrés, en livraison et à retirer.

**Widget « Envois »** : deux compteurs en direct (non livrés, en livraison), la liste des envois en cours, les plus urgents d'abord (en livraison, à retirer, échec, incident…), avec leur dernière étape, la date prévue et un lien de suivi, et un bouton **Actualiser**. L'option « Afficher les envois livrés » les ajoute à la liste.

Exemple : « quand un envoi passe à "En livraison", m'envoyer un message avec `{{triggerEvent.data.title}}` ».

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-aftership/issues).

Si la configuration indique « AfterShip refuse la clé d'API », vérifiez la clé et que votre abonnement inclut l'API Tracking.
