import { router } from 'expo-router';
import { finishedWorkouts } from '../../features/workouts/repo';
import { useQuery } from '../../shared/hooks/useQuery';
import { formatDate } from '../../shared/lib/dates';
import { plural } from '../../shared/lib/format';
import { space } from '../../shared/theme/tokens';
import { EmptyState, ListCard, ListRow } from '../../shared/ui/Blocks/blocks';
import { Header, Page } from '../../shared/ui/Page/Page';

/** История завершённых тренировок и ручных записей веса. */
export default function WorkoutHistory() {
  const { data } = useQuery(() => finishedWorkouts());
  if (!data) return <Page header={<Header title="История" />}>{null}</Page>;
  return (
    <Page header={<Header title="История" />}>
      {data.length === 0 ? (
        <EmptyState title="Пока пусто" text="После первой тренировки здесь появятся итоги, веса и заметки." />
      ) : (
        <ListCard style={{ paddingHorizontal: space.sm }}>
          {data.map((w, i) => {
            const sets = w.sets.filter((s) => !s.warmup).length;
            return (
              <ListRow
                key={w.id}
                divider={i < data.length - 1}
                title={w.title}
                sub={`${formatDate(w.date)}, ${sets} ${plural(sets, ['подход', 'подхода', 'подходов'])}${w.feeling === 'hard' ? ', тяжело' : w.feeling === 'easy' ? ', легко' : ''}${w.note ? `, ${w.note}` : ''}`}
                chevron
                onPress={() => router.push({ pathname: '/workouts/done', params: { id: w.id } })}
              />
            );
          })}
        </ListCard>
      )}
    </Page>
  );
}
