/** 같은 이름인지 견줄 때 쓰는 값. 앞뒤 빈칸, 대소문자, 한글의 저장 방식은 따지지 않는다. */
export const nameKey = (name: string): string => name.trim().normalize('NFC').toLowerCase();

/** 이름 가운데의 공백도 따지지 않을 때 */
export const compactNameKey = (name: string): string => nameKey(name).replace(/\s/g, '');
