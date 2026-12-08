export type Ballot = { questionIndex: number; targetId: string };

export type TitleResult = {
  playerId: string;
  nickname: string;
  title: string;
  prompt: string;
  votes: number;
  ballots: number;
};

const QUIET_TITLE = "نقش خاموش";
const QUIET_PROMPT = "این دور رأیی سمت تو نیامد.";

type QuestionRef = { title: string; prompt: string };

type Option = {
  qi: number;
  title: string;
  prompt: string;
  votes: number;
  ballots: number;
};

export function assignTitles(
  players: { id: string; nickname: string }[],
  questions: QuestionRef[],
  ballots: Ballot[],
): TitleResult[] {
  const received = players.map(() => questions.map(() => 0));
  const cast = questions.map(() => 0);
  const indexOf = new Map(players.map((player, index) => [player.id, index]));

  for (const ballot of ballots) {
    if (ballot.questionIndex < 0 || ballot.questionIndex >= questions.length) continue;
    cast[ballot.questionIndex] += 1;
    const target = indexOf.get(ballot.targetId);
    if (target === undefined) continue;
    received[target][ballot.questionIndex] += 1;
  }

  const dossiers = players.map((player, index) => {
    const options: Option[] = questions
      .map((question, qi) => ({
        qi,
        title: question.title,
        prompt: question.prompt,
        votes: received[index]?.[qi] ?? 0,
        ballots: cast[qi] ?? 0,
      }))
      .sort(
        (a, b) =>
          b.votes - a.votes ||
          b.votes / Math.max(1, b.ballots) - a.votes / Math.max(1, a.ballots) ||
          a.qi - b.qi,
      );
    return { player, options };
  });

  dossiers.sort((a, b) => {
    const left = a.options[0];
    const right = b.options[0];
    return (
      (right?.votes ?? 0) - (left?.votes ?? 0) ||
      (right?.votes ?? 0) / Math.max(1, right?.ballots ?? 1) -
        (left?.votes ?? 0) / Math.max(1, left?.ballots ?? 1)
    );
  });

  const used = new Set<string>();
  const chosen = new Map<string, TitleResult>();

  for (const dossier of dossiers) {
    const scored = dossier.options.filter((option) => option.votes > 0);
    const unique = scored.find((option) => !used.has(option.title));
    const pick = unique ?? scored[0];
    if (!pick) {
      chosen.set(dossier.player.id, {
        playerId: dossier.player.id,
        nickname: dossier.player.nickname,
        title: QUIET_TITLE,
        prompt: QUIET_PROMPT,
        votes: 0,
        ballots: 0,
      });
      continue;
    }
    if (!used.has(pick.title)) used.add(pick.title);
    chosen.set(dossier.player.id, {
      playerId: dossier.player.id,
      nickname: dossier.player.nickname,
      title: pick.title,
      prompt: pick.prompt,
      votes: pick.votes,
      ballots: pick.ballots,
    });
  }

  return players.map((player) => {
    const card = chosen.get(player.id);
    if (card) return card;
    return {
      playerId: player.id,
      nickname: player.nickname,
      title: QUIET_TITLE,
      prompt: QUIET_PROMPT,
      votes: 0,
      ballots: 0,
    };
  });
}
