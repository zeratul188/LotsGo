import { normalizeChecklist } from "@/app/checklist/lib/normalizeChecklist";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    const id = new URL(req.url).searchParams.get('id')?.trim();
    if (!id) {
        return NextResponse.json({ error: '회원 ID가 필요합니다.' }, { status: 400 });
    }

    try {
        const { adminDatabase, adminDB } = await import('@/utiils/firebaseAdmin');
        const [memberSnapshot, biweeklySnapshot] = await Promise.all([
            adminDB.collection('members').where('id', '==', id).limit(1).get(),
            adminDatabase.ref('/checklist/biweekly').once('value')
        ]);

        if (memberSnapshot.empty) {
            return NextResponse.json({ error: '회원을 찾을 수 없습니다.' }, { status: 404 });
        }

        const data = memberSnapshot.docs[0].data();

        return NextResponse.json({
            checklist: normalizeChecklist(data.checklist),
            schemaVersion: Number.isInteger(data.checklistSchemaVersion) ? data.checklistSchemaVersion : 1,
            daySchemaVersion: Number.isInteger(data.daySchemaVersion) ? data.daySchemaVersion : 1,
            biweekly: Number(biweeklySnapshot.val() ?? 0)
        });
    } catch (error) {
        console.error(error);
        return NextResponse.json({ error: '체크리스트 데이터를 불러오지 못했습니다.' }, { status: 500 });
    }
}
