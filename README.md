# LifeOS

Your calendar, reminders, food, habits, diary and Canvas in one place, in the order the day happens. An app for Mac and Windows that keeps everything on your own computer.

## Install on a Mac

1. Download **LifeOS.dmg** from the [newest release](https://github.com/codeRR4/lifeos-app/releases/latest).
2. Open it and drag LifeOS into Applications.
3. Open LifeOS. The first time, macOS stops it, because the app is not registered with Apple. Go to **System Settings > Privacy & Security**, scroll down, choose **Open Anyway**, then open it again. You do this once for each version. [Apple explains it here](https://support.apple.com/en-us/102445).

## Install on Windows

1. Download **LifeOS-Setup.exe** from the [newest release](https://github.com/codeRR4/lifeos-app/releases/latest). It needs 64-bit Windows 10 or 11.
2. Open it. Windows may say it protected your PC, because the app is not signed with a paid certificate. Choose **More info**, then **Run anyway**. If there is no such choice, Smart App Control is on in Windows, and it can block apps like this one completely.

## Set it up

- Open **Habits** and set your own plan: how long your run is, your week, and your targets.
- Open **Food**, then Settings, and set your calories.
- In the menu choose **File > Set up connections** to connect iCloud Calendar, Canvas, the food services and the weather. Every one is optional.

## Where your data is

- On this computer, in one file. **File > Show my data** shows it. LifeOS has no account and no server, so nobody else can see it, and it does not sync to your phone or another computer.
- Back it up with the rest of your computer, for example with Time Machine on a Mac. To make a copy by hand, quit LifeOS first, then copy the whole folder.
- Passwords and keys for your connections are locked with a key that only your account on this computer can use. On a Mac that is the keychain, and after an update macOS may ask you to allow LifeOS to use it.
- An Apple app-specific password also opens your mail and contacts to anyone who has it. Delete it at account.apple.com if you stop using LifeOS.

## What it sends

Only if you connect it:

- Calendar talks to iCloud. Canvas talks to your school.
- Weather sends the name of your town to Open-Meteo once, to find it, and after that its place on the map, rounded to about 11 km.
- Food photos and descriptions go to Google Gemini, with your own key.
- Calorie API and USDA get the words you search for in Food.

Only when you press it:

- Join opens an event's meeting, and Directions opens its place in Apple Maps, both outside LifeOS.

From the start:

- Searching for a food asks Open Food Facts.
- Food looks for Apple Health numbers on a channel at ntfy.sh with a long random name. Nothing is on it unless you set up the shortcut in Food's settings.

## Update

Download the newest version and install it over the old one. Your data stays.

LifeOS is not medical advice.

## Work on the code

`npm install`, then `npm start`. To try it with invented data, set `LIFEOS_HOME` to an empty folder first. `npm run app` builds the app for the computer it runs on.

The code is under the [MIT licence](LICENSE). Fonts and food data keep [their own terms](licences/README.md).
