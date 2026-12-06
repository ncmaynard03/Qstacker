export type Pick = 'shuffled' | 'first';

export type Track = {
    id: string;
    name: string;
    artistNames: string[];
    artistIds: string[];
    albumName: string;
    albumId: string;
    artworkUrlHi: string;
    artworkUrlLo: string;
    durationMs: number;
    trackNumber: number;
    discNumber: number;
}

export type Album = {
    id: string;
    name: string;
    artistNames: string[];
    artistIds: string[];
    artworkUrl: string;
}

export type Playlist = {
    name: string;
    id: string;
    itemsLink: string;
    itemCount: number;
    owner: string;
    collaborative: boolean;
    artworkUrl: string;
    snapshotId: string | null;
}

export function constructTrack(obj: unknown): Track {
    if (!(
        obj &&
        typeof obj === "object"
        && "id" in obj
        && "name" in obj
        && "artists" in obj
        && "album" in obj
        && "duration_ms" in obj)) {

        throw new Error("Invalid type for Track: " + (typeof (obj)))
    }

    const item = obj as {
        id: string;
        name: string;
        artists: { id: string; name: string }[];
        album: { id: string; name: string; images: { url: string }[] };
        duration_ms: number;
        track_number?: number;
        disc_number?: number;
    };

    let artistNames: string[] = [];
    let artistIds: string[] = [];
    item.artists.forEach((a) => {
        artistNames.push(a.name);
        artistIds.push(a.id);
    });

    return {
        id: item.id,
        name: item.name,
        artistNames: artistNames,
        artistIds: artistIds,
        albumName: item.album.name,
        albumId: item.album.id,
        artworkUrlHi: item.album.images?.[0]?.url ?? '',
        artworkUrlLo: item.album.images?.[2]?.url ?? item.album.images?.[0]?.url ?? '',
        durationMs: item.duration_ms,
        trackNumber: item.track_number ?? 0,
        discNumber: item.disc_number ?? 0,
    }
}

export function constructPlaylist(obj: unknown): Playlist {
    if (!(
        obj &&
        typeof obj === "object"
        && "id" in obj
        && "name" in obj
        && "collaborative" in obj
        && "owner" in obj
        && "images" in obj
        && "items" in obj
        && "snapshot_id" in obj)) {

        throw new Error("Invalid type for Playlist: " + (typeof (obj)))
    }

    const item = obj as {
        id: string;
        name: string;
        collaborative: boolean;
        owner: { id: string };
        images: { url: string }[] | null;
        items: { href: string; total: number };
        snapshot_id: string;
    };

    return {
        name: item.name,
        id: item.id,
        itemsLink: item.items.href,
        itemCount: item.items.total,
        owner: item.owner.id,
        collaborative: item.collaborative,
        artworkUrl: item.images?.[0]?.url ?? '',
        snapshotId: item.snapshot_id
    }
}
export const PLACEHOLDER_ART = `${import.meta.env.BASE_URL}placeholderAlbum.png`;
