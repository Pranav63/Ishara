import SwiftUI

struct IsharaMore: View {
    @Binding var arabic: Bool
    let openPage: (WebDestination) -> Void
    @Environment(\.isharaCopy) private var copy

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 23) {
                IsharaDisplay(title: copy("Settings and help", "الإعدادات والمساعدة"))
                VStack(alignment: .leading, spacing: 10) {
                    Text(copy("Display language", "لغة العرض"))
                        .font(.headline)
                        .foregroundStyle(IsharaColor.ink)
                    Picker(copy("Display language", "لغة العرض"), selection: $arabic) {
                        Text("English").tag(false)
                        Text("العربية").tag(true)
                    }
                    .pickerStyle(.segmented)
                }
                .padding(15)
                .isharaPanel()

                IsharaSectionTitle(title: copy("Help and privacy", "المساعدة والخصوصية"))
                VStack(spacing: 0) {
                    destination(copy("Privacy", "الخصوصية"), detail: copy("How we use your information", "كيف نستخدم معلوماتك"),
                                icon: "lock.shield", path: "/privacy")
                    Divider().overlay(IsharaColor.rule).padding(.horizontal, 14)
                    destination(copy("Service evidence", "أدلة الخدمة"), detail: copy("How Ishara was tested", "كيف اختُبرت إشارة"),
                                icon: "list.clipboard", path: "/evidence")
                    Divider().overlay(IsharaColor.rule).padding(.horizontal, 14)
                    destination(copy("Behind the scenes", "خلف الكواليس"), detail: copy("How requests are read and matched", "كيف تُقرأ الطلبات وتُطابق"),
                                icon: "gearshape.2", path: "/behind-the-scenes")
                }
                .isharaPanel()

                IsharaSectionTitle(title: copy("Team workspaces", "مساحات العمل للفِرق"))
                VStack(spacing: 0) {
                    destination(copy("Interpreter", "المترجم"), detail: copy("Manage offers and visits", "إدارة العروض والزيارات"),
                                icon: "person.crop.circle", path: "/join")
                    Divider().overlay(IsharaColor.rule).padding(.horizontal, 14)
                    destination(copy("Coordinator", "المنسق"), detail: copy("Review the dispatch queue", "راجع قائمة طلبات التنسيق"),
                                icon: "person.2", path: "/console")
                }
                .isharaPanel()
            }
            .padding(19)
            .frame(maxWidth: 540, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .isharaScreen(copy("More", "المزيد"))
    }

    private func destination(_ title: String, detail: String, icon: String, path: String) -> some View {
        Button {
            openPage(WebDestination(title: title, path: path))
        } label: {
            HStack(spacing: 12) {
                Image(systemName: icon)
                    .font(.headline)
                    .foregroundStyle(IsharaColor.action)
                    .frame(width: 27)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 3) {
                    Text(title).font(.headline).foregroundStyle(IsharaColor.ink)
                    Text(detail).font(.subheadline).foregroundStyle(IsharaColor.muted)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.forward")
                    .font(.footnote.bold())
                    .foregroundStyle(IsharaColor.muted)
                    .flipsForRightToLeftLayoutDirection(true)
                    .accessibilityHidden(true)
            }
            .padding(.vertical, 12)
            .padding(.horizontal, 14)
            .frame(minHeight: 52)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .disabled(IsharaAPI.origin == nil)
    }
}
