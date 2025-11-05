//META{"name":"Kyri Status Lyrics","source":"https://raw.githubusercontent.com/Justanewplayer19/kyrilyrics/master/kyristatuslyrics.plugin.js","website":"https://github.com/Justanewplayer19/kyrilyrics"}*//
class LyricsStatus {
  constructor() {
    this.kSpacing = "15px";
    this.kMinTimeout = 1000;
    this.currentTrack = null;
    this.updateInterval = null;
    this.lyricsInterval = null;
    this.cancel = undefined;
  }

  getName() { return "Lyrics Status"; }
  getVersion() { return "1.0.0"; }
  getAuthor() { return "Anonymous"; }
  getDescription() { return "Display current Spotify lyrics in your Discord status"; }

  setData(key, value) {
    BdApi.setData("LyricsStatus", key, value);
  }

  getData(key) {
    return BdApi.getData("LyricsStatus", key);
  }

  load() {
    this.updateSpeed = this.getData("updateSpeed") || 3000;
    this.showArtist = this.getData("showArtist") !== false;
    this.emoji = this.getData("emoji") || "🎵";
    this.enabled = this.getData("enabled") !== false;

    this.modules = this.modules || (() => {
      let m = [];
      webpackChunkdiscord_app.push([['LyricsStatus'], {}, e => {
        m = m.concat(Object.values(e.c || {}));
      }]);
      return m;
    })();

    this.status = {
      authToken: this.modules.find(m => m.exports?.default?.getToken?.name === "getToken").exports.default.getToken() || (() => {
        let proxy = document.createElement("iframe");
        document.body.appendChild(proxy);
        let token = Object.assign({}, proxy.contentWindow).window.localStorage["token"];
        document.body.removeChild(proxy);
        return JSON.parse(token);
      })(),
      spotifyModule: this.modules.find(m => m.exports?.default?.getActivity)
    };
  }

  start() {
    if (this.enabled) {
      this.updateLoop();
    }
  }

  stop() {
    if (this.cancel) {
      this.cancel();
    }
    if (this.updateInterval) {
      clearTimeout(this.updateInterval);
    }
    if (this.lyricsInterval) {
      clearTimeout(this.lyricsInterval);
    }
    this.setStatus(null);
  }

  async updateLoop() {
    let shouldContinue = true;
    this.cancel = () => { shouldContinue = false; };

    try {
      const activity = this.status.spotifyModule?.exports?.default?.getActivity?.();
      
      if (!activity || activity.name !== "Spotify") {
        this.setStatus(null);
        this.currentTrack = null;
        if (this.lyricsInterval) {
          clearTimeout(this.lyricsInterval);
          this.lyricsInterval = null;
        }
      } else {
        const trackName = activity.details;
        const artistName = activity.state;

        if (trackName && artistName) {
          const trackKey = `${trackName}:${artistName}`;
          
          if (this.currentTrack !== trackKey) {
            this.currentTrack = trackKey;
            if (this.lyricsInterval) {
              clearTimeout(this.lyricsInterval);
              this.lyricsInterval = null;
            }
            await this.fetchAndUpdateLyrics(trackName, artistName);
          }
        }
      }
    } catch (error) {
      console.error("Lyrics Status error:", error);
    }

    if (shouldContinue) {
      this.updateInterval = setTimeout(() => this.updateLoop(), 5000);
    }
  }

  async fetchAndUpdateLyrics(trackName, artistName) {
    try {
      const encodedTrack = encodeURIComponent(trackName);
      const encodedArtist = encodeURIComponent(artistName);
      const url = `https://lyrist.vercel.app/api/${encodedTrack}/${encodedArtist}`;

      const response = await fetch(url);
      if (!response.ok) throw new Error("Failed to fetch lyrics");

      const data = await response.json();
      
      if (data.lyrics) {
        this.lyricsLines = data.lyrics.split('\n').filter(line => line.trim());
        this.currentLineIndex = 0;
        this.cycleLyrics();
      }
    } catch (error) {
      console.error("Failed to fetch lyrics:", error);
      const statusText = this.showArtist ? `${trackName} - ${artistName}` : trackName;
      this.setStatus({ text: statusText, emoji_name: this.emoji });
    }
  }

  cycleLyrics() {
    if (!this.lyricsLines || this.lyricsLines.length === 0) return;

    const line = this.lyricsLines[this.currentLineIndex].trim();
    
    if (line) {
      this.setStatus({ text: line, emoji_name: this.emoji });
    }

    this.currentLineIndex = (this.currentLineIndex + 1) % this.lyricsLines.length;
    
    this.lyricsInterval = setTimeout(() => {
      if (this.currentTrack && this.lyricsLines) {
        this.cycleLyrics();
      }
    }, this.updateSpeed);
  }

  setStatus(status) {
    const req = new XMLHttpRequest();
    req.open("PATCH", "/api/v9/users/@me/settings", true);
    req.setRequestHeader("authorization", this.status.authToken);
    req.setRequestHeader("content-type", "application/json");
    req.onload = () => {
      const err = this.strError(req);
      if (err !== undefined) {
        BdApi.showToast(`Lyrics Status: Error: ${err}`, { type: "error" });
      }
    };
    if (status === {}) status = null;
    req.send(JSON.stringify({ custom_status: status }));
  }

  strError(req) {
    if (req.status < 400) return undefined;
    if (req.status === 401) return "Invalid AuthToken";

    let json = JSON.parse(req.response);
    for (const s of ["errors", "custom_status", "text", "_errors", 0, "message"])
      if ((json === undefined) || ((json = json[s]) === undefined))
        return "Unknown error";

    return json;
  }

  getSettingsPanel() {
    const settings = document.createElement("div");
    settings.style.padding = "10px";

    const enabledContainer = document.createElement("div");
    enabledContainer.style.marginBottom = this.kSpacing;
    enabledContainer.style.display = "flex";
    enabledContainer.style.alignItems = "center";

    const enabledCheckbox = document.createElement("input");
    enabledCheckbox.type = "checkbox";
    enabledCheckbox.checked = this.enabled;
    enabledCheckbox.style.marginRight = "10px";

    const enabledLabel = document.createElement("label");
    enabledLabel.textContent = "Enable lyrics status";
    enabledLabel.style.color = "#dcddde";
    enabledLabel.style.fontWeight = "bold";

    enabledContainer.appendChild(enabledCheckbox);
    enabledContainer.appendChild(enabledLabel);
    settings.appendChild(enabledContainer);

    settings.appendChild(GUI.newLabel("Update Speed (milliseconds per line)"));
    const speedInput = settings.appendChild(GUI.newNumericInput(this.updateSpeed, this.kMinTimeout));
    speedInput.style.marginBottom = this.kSpacing;

    settings.appendChild(GUI.newLabel("Emoji"));
    const emojiInput = settings.appendChild(GUI.newInput(this.emoji, "🎵"));
    emojiInput.style.marginBottom = this.kSpacing;

    const showArtistContainer = document.createElement("div");
    showArtistContainer.style.marginBottom = this.kSpacing;
    showArtistContainer.style.display = "flex";
    showArtistContainer.style.alignItems = "center";

    const showArtistCheckbox = document.createElement("input");
    showArtistCheckbox.type = "checkbox";
    showArtistCheckbox.checked = this.showArtist;
    showArtistCheckbox.style.marginRight = "10px";

    const showArtistLabel = document.createElement("label");
    showArtistLabel.textContent = "Show artist if lyrics not found";
    showArtistLabel.style.color = "#dcddde";

    showArtistContainer.appendChild(showArtistCheckbox);
    showArtistContainer.appendChild(showArtistLabel);
    settings.appendChild(showArtistContainer);

    const actions = settings.appendChild(GUI.newHBox());
    const save = actions.appendChild(GUI.setSuggested(GUI.newButton("Save")));
    save.onclick = () => {
      try {
        this.setData("enabled", enabledCheckbox.checked);
        this.setData("updateSpeed", parseInt(speedInput.value));
        this.setData("emoji", emojiInput.value);
        this.setData("showArtist", showArtistCheckbox.checked);
      } catch (e) {
        BdApi.showToast(e, { type: "error" });
        return;
      }

      BdApi.showToast("Settings were saved!", { type: "success" });

      this.stop();
      this.load();
      this.start();
    };

    return settings;
  }
}

const GUI = {
  newInput: (text = "", placeholder = "") => {
    const input = document.createElement("input");
    input.className = "bd-select";
    input.style.paddingLeft = "5px";
    input.value = String(text);
    input.placeholder = String(placeholder);
    return input;
  },

  newNumericInput: (text = "", minimum = 0, placeholder = "") => {
    const out = GUI.newInput(text, placeholder);
    out.setAttribute("type", "number");
    out.addEventListener("focusout", () => {
      if (parseInt(out.value) < minimum) {
        out.value = String(minimum);
        BdApi.showToast(`Value must not be lower than ${minimum}`, { type: "error" });
      }
    });
    return out;
  },

  newLabel: (text = "") => {
    const label = document.createElement("h5");
    label.className = "bd-settings-title bd-settings-group-title";
    label.innerText = String(text);
    return label;
  },

  newButton: (text, filled = true) => {
    const button = document.createElement("button");
    button.className = "bd-button bd-addon-button";
    if (filled) button.classList.add("bd-button-filled");
    else button.classList.add("bd-button-outlined");
    button.innerText = String(text);
    return button;
  },

  newHBox: (spacing) => {
    const hbox = document.createElement("div");
    hbox.style.display = "flex";
    hbox.style.gap = spacing;
    hbox.style.flexDirection = "row";
    return hbox;
  },

  setSuggested: (element, value = true) => {
    if (value) element.classList.add("bd-button-color-green");
    else element.classList.remove("bd-button-color-green");
    return element;
  }
};
