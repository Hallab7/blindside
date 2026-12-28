import SwiftUI
import UserNotifications

private struct TrainingCalendar: Decodable {
    struct Occurrence: Decodable {
        let series: String
        let ordinal: Int
        let label: String
        let instant: String
    }
    struct Notice: Decodable { let key: String; let label: String }
    struct Interval: Decodable {
        let state:String
        let deviceId:String?
        let remainingMs:Int
        let revision:Int
        let endsAt:String?
        let now:Double
    }
    let sessions:[Occurrence]
    let events:[Notice]
    let timer:Interval
}
struct TrainingSchedule: View {
    @ObservedObject var store:Notebook
    @State private var calendar:TrainingCalendar?
    @State private var seconds=60
    @State private var fixture=""
    @State private var when=Date().addingTimeInterval(3600)
    @State private var repeats=1
    @State private var message=""
    @State private var anchor=ProcessInfo.processInfo.systemUptime
    @State private var atAnchor=0.0
    @State private var reminders=false

    var body:some View {
        Form {
            Section("Training calendar"){
                ForEach(calendar?.sessions ?? [],id:\.instant){s in VStack(alignment:.leading){Text(s.label);Text(s.instant).font(.caption)}}
                TextField("Training session name",text:$fixture)
                DatePicker("Venue time",selection:$when)
                Stepper("Weekly occurrences: \(repeats)",value:$repeats,in:1...52)
                Button("Save training time"){store.perform{
                    let formatter=DateFormatter();formatter.locale=Locale(identifier:"en_US_POSIX");formatter.timeZone = .current;formatter.dateFormat="yyyy-MM-dd'T'HH:mm"
                    try await store.send("schedule",["action":"save","series":UUID().uuidString,"from":0,"revision":0,"label":fixture,"zone":TimeZone.current.identifier,"local":formatter.string(from:when),"weeks":repeats,"fold":"earlier"])
                    fixture="";try await refresh()
                }}.disabled(fixture.isEmpty)
            }
            Section("Interval"){
                if let t=calendar?.timer {
                    TimelineView(.periodic(from:.now,by:1)){_ in
                        let elapsed=t.state=="running" ? ProcessInfo.processInfo.systemUptime-anchor : 0
                        Text("\(Int(ceil(max(0,atAnchor-elapsed)))) s · \(t.state)").font(.title2.monospacedDigit())
                    }
                    if ["running","paused"].contains(t.state) {
                        if t.deviceId == store.grant?.deviceId {
                            Button(t.state=="paused" ? "Resume" : "Pause"){act(t.state=="paused" ? "resume" : "pause")}
                            Button("Extend 30 seconds"){act("extend")}
                            Button("Finish interval"){act("finish")}
                        }else{Button("Take over interval on this device"){act("takeover")}}
                    }else{
                        Stepper("Interval: \(seconds) seconds",value:$seconds,in:5...7200,step:5)
                        Button("Start interval"){act("start")}
                    }
                }
                Toggle("Local completion reminder",isOn:$reminders).onChange(of:reminders){_,enabled in
                    if enabled { Task{do{reminders=try await UNUserNotificationCenter.current().requestAuthorization(options:[.alert,.sound]);try await refresh()}catch{message=error.localizedDescription}} }
                    else{UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers:[timerKey])}
                }
            }
            Section { RemoteReminders(store:store) }
            Section("Inbox"){
                ForEach(calendar?.events ?? [],id:\.key){e in
                    VStack(alignment:.leading){Text(e.label);HStack{
                        Button("Mark read"){store.perform{try await store.send("inbox",["action":"read","key":e.key]);try await refresh()}}
                        Button("Snooze"){store.perform{try await store.send("inbox",["action":"snooze","key":e.key]);try await refresh()}}
                    }.buttonStyle(.borderless)}
                }
            }
            Text(message.isEmpty ? store.message : message)
        }.navigationTitle("Schedule and inbox").task{
            while !Task.isCancelled {do{try await refresh()}catch{message=error.localizedDescription};try? await Task.sleep(for:.seconds(10))}
        }
    }
    private var timerKey:String { "blindside-interval-"+(store.grant?.accountId ?? "") }
    private func act(_ action:String){guard let t=calendar?.timer else{return};store.perform{
        try await store.send("timer",["id":UUID().uuidString,"action":action,"revision":t.revision,"seconds":seconds,"confirm":action=="takeover"])
        try await refresh()
    }}
    private func refresh()async throws{
        let result=try await store.read("schedule",as:TrainingCalendar.self);calendar=result
        let t=result.timer
        let fmt=ISO8601DateFormatter();fmt.formatOptions=[.withInternetDateTime,.withFractionalSeconds]
        let end=t.endsAt.flatMap{fmt.date(from:$0)}?.timeIntervalSince1970
        anchor=ProcessInfo.processInfo.systemUptime;atAnchor=end.map{max(0,$0-t.now/1000)} ?? Double(t.remainingMs)/1000
        let center=UNUserNotificationCenter.current()
        if t.state != "running" || t.deviceId != store.grant?.deviceId {center.removePendingNotificationRequests(withIdentifiers:[timerKey]);return}
        if reminders && atAnchor>=1 {
            let content=UNMutableNotificationContent();content.title="Blindside";content.body="Your training interval is complete.";content.sound = .default
            try await center.add(UNNotificationRequest(identifier:timerKey,content:content,trigger:UNTimeIntervalNotificationTrigger(timeInterval:atAnchor,repeats:false)))
        }
    }
}
