'use strict';
// Bản dịch tiếng Anh, khóa là chuỗi tiếng Việt gốc. {0}, {1} là chỗ điền giá trị.
const EN = {
  // Khung trang
  'Chế độ đồng hồ': 'Clock mode', 'Đồng hồ': 'Clock', 'Bấm giờ': 'Stopwatch', 'Hẹn giờ': 'Timer', 'Báo thức': 'Alarm', 'Sự kiện': 'Events',
  'Tập trung': 'Focus', 'Nghỉ ngắn': 'Short break', 'Nghỉ dài': 'Long break',
  'Bắt đầu': 'Start', 'Tạm dừng': 'Pause', 'Tiếp tục': 'Resume', 'Đặt lại': 'Reset', 'Ghi vòng': 'Lap', 'Bỏ qua': 'Skip', '+1 phút': '+1 min',
  'ngày': 'days', 'giờ': 'hours', 'phút': 'min', 'giây': 'sec',
  'Thêm': 'Add', 'Nhãn': 'Label', 'Nhãn báo thức': 'Alarm label', 'Giờ báo thức': 'Alarm time', 'Lặp lại vào': 'Repeat on',
  'T2': 'Mon', 'T3': 'Tue', 'T4': 'Wed', 'T5': 'Thu', 'T6': 'Fri', 'T7': 'Sat', 'CN': 'Sun',
  'Tên sự kiện': 'Event name', 'Chọn ngày giờ': 'Pick date and time', 'Tháng': 'Month', 'Tháng trước': 'Previous month', 'Tháng sau': 'Next month', 'Giờ': 'Hour', 'Phút': 'Minute', 'Xong': 'Done',
  'Nhạc': 'Music', 'Nhạc (M)': 'Music (M)', 'Đóng nhạc': 'Close music', 'Dán link nhạc': 'Paste a music link', 'Link nhạc': 'Music link',
  'Tên (tùy chọn)': 'Name (optional)', 'Tên': 'Name', 'Phát': 'Play', 'Trình phát nhạc': 'Music player',
  'Hỗ trợ YouTube, Spotify, SoundCloud, Apple Music và link file mp3, ogg, wav, m4a.': 'Works with YouTube, Spotify, SoundCloud, Apple Music, and links to mp3, ogg, wav or m4a files.',
  'Việc cần làm': 'To-do', 'Việc cần làm (L)': 'To-do (L)', 'Đóng việc cần làm': 'Close to-do', 'Thêm việc': 'Add a task', 'Việc mới': 'New task', 'Xóa việc đã xong': 'Clear completed',
  'Chỉ hiện đồng hồ (F)': 'Show only the clock (F)', 'Đổi nền đen hoặc trắng': 'Switch black or white', 'Đen / trắng (T)': 'Black / white (T)',
  'Cài đặt': 'Settings', 'Cài đặt (S)': 'Settings (S)', 'Đóng cài đặt': 'Close settings', 'Hiện lại các nút (Esc)': 'Show controls (Esc)',
  // Cài đặt
  'Hiển thị': 'Display', 'Ngôn ngữ': 'Language', 'Kiểu số': 'Number style', 'Mặt đồng hồ': 'Clock face', 'Đồng hồ 24 giờ': '24-hour clock', 'Hiện giây': 'Show seconds',
  'Mỏng': 'Thin', 'Dày': 'Bold', 'Vừa': 'Medium', 'Chiều cao số': 'Number height', 'Tự động': 'Automatic', 'Chỉ số': 'Digits only', 'Vòng tròn': 'Circle',
  'Âm báo': 'Sounds', 'Chuông': 'Bell', 'Chuông xoay': 'Singing bowl', 'Điện tử': 'Digital', 'Bình minh': 'Sunrise', 'Báo thức, sự kiện': 'Alarm, events',
  'Âm lượng': 'Volume', 'Chuông của bạn': 'Your own sounds', 'Tải file lên': 'Upload file', 'Chuông {0}': '{0} sound', 'Nghe thử chuông {0}': 'Preview {0} sound',
  'Tự chạy phiên tiếp theo': 'Start the next session automatically',
  'Thông báo': 'Notifications', 'Thông báo của trình duyệt': 'Browser notifications', 'Bật': 'Turn on', 'Đã bật': 'On', 'Bị chặn': 'Blocked', 'Không hỗ trợ': 'Not supported',
  'Phím tắt': 'Shortcuts', 'chạy, dừng': 'start, pause', 'đặt lại': 'reset', 'đổi chế độ': 'switch mode', 'tập trung': 'focus', 'nhạc': 'music', 'việc': 'to-do', 'đen, trắng': 'black, white', 'cài đặt': 'settings',
  // Trạng thái
  '{0} ngày': '{0}d', '{0} giờ': '{0} h', '{0} phút': '{0} min', '{0} giây': '{0} sec',
  'Vòng {0}': 'Lap {0}', 'Vòng {0}: {1}': 'Lap {0}: {1}', 'Kết thúc lúc {0}': 'Ends at {0}', 'Đang tạm dừng': 'Paused',
  'Mốc khác': 'More presets',
  '{0} reo sau {1}': '{0} rings in {1}', 'Chưa bật báo thức nào': 'No alarms on', 'Hằng ngày': 'Every day', 'Một lần': 'Once',
  'Bật báo thức {0}': 'Turn on the {0} alarm', 'Xóa báo thức {0}': 'Delete the {0} alarm', 'Đã lỡ báo thức {0} lúc {1}': 'Missed alarm {0} at {1}',
  'Hôm nay đã xong {0} phiên': 'Sessions done today: {0}',
  'Còn lại đến {0}': 'Until {0}', '{0} đã diễn ra': '{0} has passed', 'Đã diễn ra': 'Passed', 'Thêm một sự kiện để bắt đầu đếm ngược': 'Add an event to start counting down',
  'Hãy chọn thời điểm trong tương lai': 'Pick a time in the future',
  'Sửa nội dung': 'Edit task', 'Xong: {0}': 'Done: {0}', 'Xóa: {0}': 'Delete: {0}', 'Xóa {0}': 'Delete {0}', 'Xong {0} trên {1}': '{0} of {1} done',
  'Chưa có việc nào. Thêm việc đầu tiên ở trên.': 'No tasks yet. Add your first one above.',
  'Phát {0}': 'Play {0}', 'Đang mở': 'Now open', 'Video YouTube': 'YouTube video', 'Playlist YouTube': 'YouTube playlist',
  'Bài hát Spotify': 'Spotify song', 'Album Spotify': 'Spotify album', 'Playlist Spotify': 'Spotify playlist', 'Nghệ sĩ Spotify': 'Spotify artist', 'Podcast Spotify': 'Spotify podcast',
  // Chuông reo
  'Tắt chuông': 'Stop', 'Hết giờ': "Time's up", 'Thêm 5 phút': 'Add 5 min', 'Báo thức {0}': 'Alarm {0}', 'Đến giờ rồi': "It's time", 'Báo lại sau 5 phút': 'Snooze 5 min',
  'Xong một phiên tập trung': 'Focus session done', 'Hết giờ nghỉ': 'Break is over', 'Tiếp theo: {0} {1} phút': 'Up next: {0}, {1} min', 'Bắt đầu luôn': 'Start now',
  '{0} lúc {1}': '{0} at {1}', '{0}. {1} bắt đầu': '{0}. {1} started', 'Hẹn giờ đã kết thúc lúc {0}': 'Timer ended at {0}',
  // Hộp sửa mốc
  'Chạm vào số để nhập': 'Tap a number to type', 'Bấm vào số để nhập, hoặc cuộn để chỉnh': 'Click a number to type, or scroll to adjust', 'Bốn mốc đầu hiện sẵn bên ngoài': 'The first four show on the main screen',
  'Mốc hẹn giờ': 'Timer presets', 'Mốc Pomodoro': 'Pomodoro presets', 'Sửa các mốc': 'Edit presets', 'Đưa lên trên': 'Move up', 'Xóa mốc này': 'Delete this preset',
  '+ Thêm mốc': '+ Add preset', 'Lưu': 'Save', 'Đóng': 'Close', 'Cần giữ lại ít nhất một mốc': 'Keep at least one preset', 'Nghỉ': 'Break', 'Số phiên': 'Sessions', 'Giây': 'Second',
  '+ Thêm báo thức': '+ Add alarm', 'Báo thức mới': 'New alarm', '+ Thêm sự kiện': '+ Add event', 'Sự kiện mới': 'New event', 'Hiệu ứng theo chuột': 'Mouse effect',
  // Thống kê, việc đang làm
  'Thống kê': 'Statistics', 'Thống kê (K)': 'Statistics (K)', 'thống kê': 'statistics', 'Hôm nay': 'Today', 'Chuỗi ngày': 'Streak', '{0} ngày liền': '{0} days', 'Từ {0} phút mỗi ngày': '{0}+ min a day',
  'Tuần này': 'This week', 'Cả tuần': 'Whole week', '{0} phiên': '{0} sessions', 'Tuần trước': 'Previous week', 'Tuần sau': 'Next week', 'Phút tập trung mỗi ngày': 'Focus minutes per day',
  'Mục tiêu {0} phút': 'Goal {0} min', 'Mục tiêu mỗi ngày (phút)': 'Daily goal (min)', 'Theo việc': 'By task', 'Không gắn việc hoặc việc khác': 'No task or other tasks',
  'Chọn việc đang làm trong vòng Pomodoro để biết mỗi việc tốn bao lâu.': 'Pick a task inside the Pomodoro circle to see how long each one takes.',
  'Việc đang làm': 'Current task', 'Chọn việc': 'Pick a task', 'Không gắn việc': 'No task', '+ Thêm việc': '+ Add a task', 'Đang làm: {0}': 'Working on: {0}',
  // Âm thanh nền
  'Âm thanh nền': 'Background sounds', 'Phát âm thanh nền': 'Play background sounds', 'Dừng âm thanh nền': 'Stop background sounds',
  'Mưa': 'Rain', 'Sóng biển': 'Ocean waves', 'Gió': 'Wind', 'Lửa trại': 'Campfire', 'Ồn trắng': 'White noise', 'Ồn nâu': 'Brown noise',
  // Giờ nghỉ, cài ứng dụng
  'Hướng dẫn thở và nhắc nghỉ mắt': 'Guided breathing and eye breaks', 'Hít vào': 'Breathe in', 'Thở ra': 'Breathe out',
  'Nhìn ra xa khoảng 6 mét cho mắt nghỉ': 'Look about 6 metres away to rest your eyes', 'Đứng dậy vươn vai một chút': 'Stand up and stretch', 'Uống một ngụm nước': 'Have a sip of water',
  'Thả lỏng vai và cổ': 'Relax your shoulders and neck', 'Chớp mắt chậm vài lần': 'Blink slowly a few times', 'Cài như một ứng dụng': 'Install as an app', 'Cài': 'Install',
  // Trình phát nhạc, việc con
  'Danh sách phát': 'Queue', 'Hiện video': 'Show video', 'Lịch sử nghe': 'Listening history', 'Xóa lịch sử': 'Clear history', 'Phát ngẫu nhiên': 'Shuffle', 'Lặp lại tất cả': 'Repeat all', 'Lặp lại một bài': 'Repeat one', 'Không lặp lại': 'Repeat off', 'Bài {0}': 'Track {0}', 'Trực tiếp': 'Live', 'Đang phát': 'Playing', 'phát, dừng nhạc': 'play, pause music',
  'YouTube không cho phát video này ở trang khác.': "YouTube doesn't allow this video to play on other sites.",
  '+ Việc con': '+ Subtask', 'Việc con {0}/{1}': 'Subtasks {0}/{1}', 'Thêm việc con': 'Add a subtask',
  // Lỗi
  'Nhập tên sự kiện': 'Enter an event name', 'Nhập nội dung việc': 'Enter a task', 'Dán link nhạc trước': 'Paste a music link first',
  'Vị trí phát': 'Seek', 'Âm lượng nhạc': 'Music volume', 'Bài trước': 'Previous', 'Bài sau': 'Next',
  'Không phát được file này. Kiểm tra lại link.': "This file couldn't be played. Check the link.",
  'Chưa hỗ trợ link này. Dùng link YouTube, Spotify, SoundCloud, Apple Music hoặc file âm thanh.': "This link isn't supported. Use a YouTube, Spotify, SoundCloud, Apple Music or audio file link.",
  'YouTube không phát khi mở thẳng file. Hãy mở trang qua http://localhost.': "YouTube can't play when the page is opened as a file. Open it through http://localhost.",
  'Trình duyệt không cho lưu dữ liệu': "The browser won't save data", 'File quá lớn, tối đa 15 MB': 'File too large, 15 MB at most',
  'Trình duyệt không đọc được file âm thanh này': "The browser can't read this audio file", 'Không lưu được file này': "This file couldn't be saved", 'Không xóa được file này': "This file couldn't be deleted",
  'Đã thêm. Chọn chuông này trong danh sách phía trên': 'Added. Pick it from the lists above',
};
