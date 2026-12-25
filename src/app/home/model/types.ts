export type ContentLevels = {
    startLevel: number,
    endLevel: number
}

export type Notice = {
    title: string,
    date: string,
    link: string,
    type?: string
}

export type LostarkEvent = {
    title: string,
    thumbnail: string,
    link: string,
    startDate: string,
    endDate: string
}

export type MajorUpdate = {
    id: string,
    url: string,
    title: string,
    sub: string,
    color: string,
    isBlack: boolean,
    storagePath?: string
}
