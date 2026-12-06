# Qstacker

## About
Qstacker is a tool designed to provide a workaround for spotify's atrocious shuffle randomization. Spotify often replays many of the same tracks repeatedly across multiple sessions while other tracks almost never play, especially when it comes to large playlists. Using Qstacker you can easily customize your own queue without having to skip through tracks while listening or queue up the tracks you want one by one. Your spotify login and clientId are only stored in your browser for your convenience, as Qstacker does not use a server and cannot save your information anywhere. This application is hosted statically through Github Pages or you can clone and host it yourself, and it works on both desktop and mobile browsers. In the future I intend to add a playlist editor functionality and potentially compatability with Apple music and other streaming services. Spotify is extremely restrictive with their API and now only allows large corporations to publish applications, which is why you have to create your own clientId (explained under setup and on the application) to be able to use it. Because of this I also had to figure out a lot of workarounds (ex. adding your custom queue to a private playlist instead of being very limited on the amount of tracks you can stack), so if you find any problems please let me know on the issues page. 

## Setup
1. To get your client ID, go to https://developer.spotify.com/dashboard and create a new application (you must have spotify premium to do this). Make the name and description whatever you want. Copy the link from the Qstacker page into spotify's Redirect URI's section. If self hosting, set your own in the .env file. By default this will be http://127.0.0.1:5173 , localhost will not work. Under API/SDK's select Web API and accept the terms and conditions, then save. 

2. Copy the ClientID and paste it into Qstacker. You do NOT need the client secret. 

3. Click save and then log in with your spotify account. Your playlists and current playback should be displayed automatically.

## Usage
1. Select the playlist you want to pick from on the left tab. You can stage tracks from multiple playlists in the same session if you'd like. 

2. Set the number of tracks you want to add at a time and make your selections. You can filter where each pick chooses from by artists, albums, or by text search, and also set the picking order as the original playlist order or shuffled. 

3. After you have some tracks staged you can remove them, reorder them, or randomly repick a track. Repicking a track from a list filtered by artist or album will pick from that same filtered list. 

4. Make sure you have something actively playing on spotify and then click play staged. If you don't want to keep listening to the song that is playing, uncheck 'keep current track' first. When playing from Qstacker your shuffle will be toggled off to keep the order that you have set, but you can turn this back on to change the order. 

5. You can see what tracks are coming up next on the Queue tab, but this will be limited to ~20 tracks and may appear out of order according to spotify's documentation. 