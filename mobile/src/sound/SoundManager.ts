// ============================================================
// BY ONE AYO -- Sound Manager
// Manages sound effects using expo-av with singleton pattern.
// Sound files are placeholder paths — actual assets to be bundled.
// Gracefully no-ops when files are not found.
// ============================================================

import { Audio, AVPlaybackStatus } from 'expo-av';

// --- Sound Types ---

export type SoundName =
  | 'CLASH'
  | 'AUTO_ATTACK'
  | 'LAST_STAND'
  | 'MESSAGE_SEND'
  | 'MESSAGE_RECEIVE'
  | 'TYPING'
  | 'VICTORY'
  | 'DEFEAT'
  | 'BUTTON_PRESS'
  | 'XP_GAIN';

// --- Sound Config ---

interface SoundConfig {
  file: ReturnType<typeof require>;
  volume: number;
}

const SOUND_MAP: Record<SoundName, SoundConfig> = {
  CLASH: {
    file: require('../assets/sounds/clash.mp3'),
    volume: 0.8,
  },
  AUTO_ATTACK: {
    file: require('../assets/sounds/auto_attack.mp3'),
    volume: 0.9,
  },
  LAST_STAND: {
    file: require('../assets/sounds/last_stand.mp3'),
    volume: 1.0,
  },
  MESSAGE_SEND: {
    file: require('../assets/sounds/message_send.mp3'),
    volume: 0.3,
  },
  MESSAGE_RECEIVE: {
    file: require('../assets/sounds/message_receive.mp3'),
    volume: 0.3,
  },
  TYPING: {
    file: require('../assets/sounds/typing.mp3'),
    volume: 0.15,
  },
  VICTORY: {
    file: require('../assets/sounds/victory.mp3'),
    volume: 0.7,
  },
  DEFEAT: {
    file: require('../assets/sounds/defeat.mp3'),
    volume: 0.7,
  },
  BUTTON_PRESS: {
    file: require('../assets/sounds/button_press.mp3'),
    volume: 0.2,
  },
  XP_GAIN: {
    file: require('../assets/sounds/xp_gain.mp3'),
    volume: 0.5,
  },
};

// --- Sound Manager ---

class SoundManager {
  private sounds: Map<SoundName, Audio.Sound> = new Map();
  private muted = false;
  private loaded = false;

  /**
   * Preload all sound effects into memory.
   * Silently skips any sound file that fails to load.
   */
  async preload(): Promise<void> {
    if (this.loaded) return;

    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
    });

    const entries = Object.entries(SOUND_MAP) as [SoundName, SoundConfig][];

    await Promise.allSettled(
      entries.map(async ([name, config]) => {
        try {
          const { sound } = await Audio.Sound.createAsync(config.file, {
            volume: config.volume,
            shouldPlay: false,
          });
          this.sounds.set(name, sound);
        } catch {
          // Sound file not found or invalid — skip silently
        }
      }),
    );

    this.loaded = true;
  }

  /**
   * Play a sound effect by name.
   * No-op if muted, not loaded, or sound not found.
   */
  async play(name: SoundName): Promise<void> {
    if (this.muted || !this.loaded) return;

    const sound = this.sounds.get(name);
    if (!sound) return;

    try {
      const status = (await sound.getStatusAsync()) as AVPlaybackStatus;

      if (status.isLoaded) {
        // Reset to beginning if already playing
        if (status.isPlaying) {
          await sound.setPositionAsync(0);
          await sound.pauseAsync();
        }
        await sound.playAsync();
      }
    } catch {
      // Graceful no-op on playback error
    }
  }

  /**
   * Mute or unmute all sounds.
   */
  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  /**
   * Check if currently muted.
   */
  isMuted(): boolean {
    return this.muted;
  }

  /**
   * Set volume for a specific sound type.
   * No-op if sound is not loaded.
   */
  async setVolume(name: SoundName, volume: number): Promise<void> {
    const sound = this.sounds.get(name);
    if (!sound) return;

    try {
      await sound.setVolumeAsync(volume);
    } catch {
      // Graceful no-op
    }
  }

  /**
   * Unload all sounds and release resources.
   */
  async unload(): Promise<void> {
    const unloadPromises = Array.from(this.sounds.values()).map((sound) =>
      sound.unloadAsync().catch(() => {}),
    );

    await Promise.allSettled(unloadPromises);
    this.sounds.clear();
    this.loaded = false;
  }
}

// --- Singleton Export ---

export const soundManager = new SoundManager();
