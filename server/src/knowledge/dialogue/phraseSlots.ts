import type { TimeOfDayLines } from './dialogueTypes.js';

/**
 * Opening and closing slots wrapped around a core line. An empty opening is also a choice
 * (the composer adds it), so short lines stay short.
 *
 * Openings with {name}: when one is used, the core's own {name} is spoken as "bạn" so the
 * name is not repeated twice in a row.
 */

/** Named openings, any time of day (used before order confirmations). */
export const NAMED_OPENINGS: readonly string[] = [
  'Hello {name} nha!',
  'Ôi {name} mới ghé nè!',
  'Quán thấy {name} rồi nha!',
  'Chào {name} buổi {timeOfDay} vui vẻ nhé!',
  'Dạ {name} ơi!',
  'A, {name} đây rồi!',
  'Ơi {name}!',
  'Có quán đây {name} ơi!',
  'Nghe rồi nè {name}!',
  'Okela {name} nha!',
  '{name} ơi, quán nghe nè!',
  'Hi {name}, buổi {timeOfDay} an lành nha!',
  'Úi, {name} gọi quán hả!',
  'Dạ dạ, {name} ơi!',
  'Quán có mặt liền nè {name}!',
  'Á {name} kìa!',
];

/** Name-free remarks tied to the real time of day (used before greetings and idle chatter). */
export const AMBIENT_OPENINGS_BY_TIME: TimeOfDayLines = {
  sáng: [
    'Sáng sớm mà quán đã rộn ràng rồi nè!',
    'Buổi sáng mát mẻ ghê!',
    'Sáng nay trời đẹp ghê luôn á!',
    'Mới sáng ra đã có khách ghé, vui quá trời!',
  ],
  trưa: [
    'Trưa rồi nè cả nhà!',
    'Giờ trưa nắng nóng ghê!',
    'Trưa trưa ghé quán là chuẩn bài luôn!',
    'Buổi trưa mà quán vẫn đông vui nè!',
  ],
  chiều: [
    'Chiều chiều rảnh rỗi nè!',
    'Buổi chiều nhẹ nhàng ghê!',
    'Chiều nay gió mát dễ chịu ghê!',
    'Xế chiều rồi mà quán vẫn rộn ràng nè!',
  ],
  tối: [
    'Tối rồi mà quán vẫn đông vui ghê!',
    'Buổi tối thư giãn chút nha!',
    'Tối nay quán lên đèn xinh xỉu luôn!',
    'Tối tối ghé quán ngồi chill là hết sảy!',
  ],
  khuya: [
    'Khuya rồi mà vẫn có người thức cùng quán nè!',
    'Giờ này là giờ của mấy cú đêm nè!',
    'Đêm khuya yên tĩnh ghê!',
    'Khuya khoắt mà quán vẫn sáng đèn nha!',
  ],
};

/** Name-free openings that fit any hour. */
export const AMBIENT_OPENINGS_ANYTIME: readonly string[] = [
  'Ui!',
  'Ồ!',
  'Ơ kìa!',
  'Vui ghê!',
];

/** Closings: appear with the composer's closing chance after a core line. */
export const CLOSINGS: readonly string[] = [
  'Cứ thoải mái tương tác cùng mọi người nha!',
  'Chúc {name} xem live vui vẻ nhé!',
  'Ngồi chơi với quán lâu lâu nha!',
  'Có gì cần cứ gọi quán nha!',
  'Cả nhà cứ tự nhiên như ở nhà nha!',
  'Quán vui lắm khi có mọi người ở đây!',
  'Chúc cả nhà một buổi {timeOfDay} thật chill nha!',
  'Thích món nào cứ gõ tên món là được nha!',
  'Mọi người trò chuyện với nhau cho vui nha!',
  'Hôm nay quán mở nhạc chill lắm á!',
  'Nghỉ ngơi xíu rồi làm việc tiếp nha!',
  'Nhớ uống đủ nước nha mọi người!',
  'Buổi {timeOfDay} nay vui hơn nhờ có mọi người đó!',
  'Cảm ơn {name} đã ghé chơi với quán nha!',
  'Hẹn gặp mọi người ở quầy nha!',
  'Ở đây có quán bầu bạn cùng nè!',
  'Thả lỏng chút cho đỡ mệt nha!',
  'Cứ chill với quán nha!',
];
