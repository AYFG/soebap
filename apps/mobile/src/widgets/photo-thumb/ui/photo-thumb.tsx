import { useRouter } from 'expo-router';
import { Image, Pressable } from 'react-native';

import { MEAL_SLOT_LABELS } from '@/entities/meal';
import type { MealPhoto } from '@/entities/meal-photo';
import { photoUri } from '@/shared/photos';

/** 확인을 마친 음식 사진. 누르면 크게 본다. */
export function PhotoThumb({ photo }: { photo: MealPhoto }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={`${photo.slot ? `${MEAL_SLOT_LABELS[photo.slot]} ` : ''}사진 크게 보기`}
      onPress={() => router.push({ pathname: '/meals/photo', params: { id: photo.id } })}
      className="active:opacity-60"
    >
      <Image source={{ uri: photoUri(photo.id) }} resizeMethod="resize" className="h-16 w-16" />
    </Pressable>
  );
}
