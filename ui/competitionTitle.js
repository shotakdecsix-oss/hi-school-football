// 旧セーブや確認用データの内部名は、画面で大会名にそろえる。
export function competitionTitle(name) {
  return name==='県リーグ・試験組（仮）'?'県リーグ':name;
}
