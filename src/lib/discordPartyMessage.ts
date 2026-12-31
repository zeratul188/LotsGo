type StoredParticipant = {
    discordUserId?: unknown,
    characterName?: unknown,
    characterClassName?: unknown,
    itemAvgLevel?: unknown,
    combatPower?: unknown,
    role?: unknown
};

type StoredParty = {
    title?: unknown,
    bossName?: unknown,
    bossNames?: unknown,
    dateText?: unknown,
    maxParticipants?: unknown,
    participants?: unknown,
    ownerId?: unknown
};

function text(value: unknown): string {
    return typeof value === "string" ? value : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
}

export function buildDiscordPartyMessage(partyId: string, party: StoredParty) {
    const bossNames = Array.isArray(party.bossNames)
        ? party.bossNames.filter((name): name is string => typeof name === "string" && !!name)
        : [];
    const raids = bossNames.length ? bossNames : [text(party.bossName)].filter(Boolean);
    const participants = Array.isArray(party.participants)
        ? party.participants.filter((participant): participant is StoredParticipant => participant !== null && typeof participant === "object")
        : [];
    const maxParticipants = typeof party.maxParticipants === "number" && Number.isInteger(party.maxParticipants) && party.maxParticipants > 0
        ? party.maxParticipants : 4;
    const participantLines = participants.map(participant => {
        const roleEmoji = participant.role === "support" ? "➕" : "⚔️";
        const mention = text(participant.discordUserId) ? ` <@${text(participant.discordUserId)}>` : "";
        return `${roleEmoji} ${text(participant.characterName) || "이름 없음"}${mention} · ${text(participant.characterClassName) || "직업 없음"} · Lv.${text(participant.itemAvgLevel) || "-"} · 🗡️ ${text(participant.combatPower) || "-"}`;
    });
    const occupiedSlots = participants.map(participant => participant.role === "support" ? "🟢" : "🔴").join("");
    const slotLine = `${occupiedSlots}${"⚪".repeat(Math.max(0, maxParticipants - participants.length))} ${participants.length}/${maxParticipants}`;
    const dealerCount = participants.filter(participant => participant.role !== "support").length;
    const supportCount = participants.length - dealerCount;
    const emptySlots = Math.max(0, maxParticipants - participants.length);
    const remainingDealers = Math.min(emptySlots, Math.max(0, maxParticipants / 4 * 3 - dealerCount));
    const remainingSupports = Math.min(emptySlots - remainingDealers, Math.max(0, maxParticipants / 4 - supportCount));
    const showRoleSlots = maxParticipants >= 4 && maxParticipants % 4 === 0;
    const roleLine = showRoleSlots
        ? `\n${"⚔️".repeat(remainingDealers)}${"➕".repeat(remainingSupports)} [남은 자리 : 딜${remainingDealers}폿${remainingSupports}]`
        : "";

    return {
        embeds: [{
            color: 0x5865f2,
            title: text(party.title),
            fields: [
                { name: "레이드", value: raids.join("\n") || "레이드 정보 없음", inline: true },
                { name: "일정", value: text(party.dateText) || "일정 정보 없음", inline: true },
                { name: "참여 캐릭터", value: participantLines.join("\n") || "아직 참여한 캐릭터가 없습니다.", inline: false },
                { name: "참여 인원", value: slotLine + roleLine, inline: false },
                { name: "파티장", value: text(party.ownerId) ? `<@${text(party.ownerId)}>` : "파티장 정보 없음", inline: false }
            ],
            footer: { text: "파티 데이터는 생성 후 30일 뒤 자동 삭제됩니다. 메시지를 직접 삭제하지 말고 삭제하기 버튼을 이용해주세요. 참여자만 알림을 보낼 수 있으며, 파티장만 삭제할 수 있습니다." }
        }],
        components: [{
            type: 1,
            components: [
                { type: 2, style: 3, custom_id: `party:join:${partyId}`, label: "참여하기" },
                { type: 2, style: 2, custom_id: `party:leave:${partyId}`, label: "참여취소" },
                { type: 2, style: 1, custom_id: `party:notify:${partyId}`, label: "알림" },
                { type: 2, style: 4, custom_id: `party:delete:${partyId}`, label: "삭제하기" }
            ]
        }],
        allowed_mentions: { parse: [] }
    };
}
