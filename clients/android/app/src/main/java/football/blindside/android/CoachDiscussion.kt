package football.blindside.android

import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

@Composable
fun CoachDiscussion(store: Notebook, lesson: JSONObject) {
    val id = lesson.getString("id")
    val root = "lessons/$id"
    var expanded by rememberSaveable(id) { mutableStateOf(false) }
    var people by remember(id) { mutableStateOf(emptyList<JSONObject>()) }
    var messages by remember(id) { mutableStateOf(emptyList<JSONObject>()) }
    var recipient by remember(id) { mutableStateOf("") }
    var share by remember(id) { mutableStateOf(false) }
    var draft by remember(id) { mutableStateOf("") }
    var seconds by remember(id) { mutableStateOf("0") }

    suspend fun refresh() {
        people = JSONArray(store.api.request("$root/assignment", token = store.token)).objects()
        share = people.firstOrNull()?.optBoolean("share") == true
    }
    suspend fun open(player: String) {
        recipient = ""
        messages = emptyList()
        draft = ""
        seconds = "0"
        messages = JSONArray(store.api.request("$root/feedback/$player", token = store.token)).objects()
        recipient = player
    }
    fun change(input: JSONObject) {
        val player = recipient
        store.perform {
            val bytes = store.api.request("$root/feedback/$player", "POST", store.token, jsonBody(input.toString()))
            messages = JSONArray(bytes).objects()
            draft = ""
            refresh()
        }
    }

    OutlinedButton(onClick = { expanded = !expanded }) { Text("Assignment and feedback") }
    if (!expanded) return
    LaunchedEffect(id) {
        try { refresh() } catch (e: Exception) { store.message = e.message.orEmpty() }
    }
    if (lesson.optBoolean("author")) {
        if (people.isEmpty()) Text("This decision has no assigned players.")
        for (person in people) {
            Text(person.getString("email") + " · " + person.getString("status"))
            person.optJSONObject("response")?.let { response ->
                Text(response.getString("choice") + " · " + response.getString("reason"))
                if (!person.isNull("reflection")) Text(person.getString("reflection"))
                TextButton(onClick = { store.perform { open(person.getString("id")) } }) { Text("Open feedback") }
            }
        }
    } else {
        Text("Assignment · " + (people.firstOrNull()?.optString("status") ?: "unopened"))
        FilterChip(selected = share, onClick = { share = !share }, label = { Text("Share response and reflection with coach") })
        for (status in listOf("accepted", "declined")) {
            TextButton(onClick = {
                store.perform {
                    store.write("$root/assignment", JSONObject().put("status", status).put("share", share))
                    recipient = ""
                    messages = emptyList()
                    draft = ""
                    refresh()
                }
            }) { Text(if (status == "accepted") "Accept assignment and save sharing" else "Decline assignment") }
        }
        if (people.firstOrNull()?.optBoolean("share") == true && !lesson.isNull("outcome")) {
            TextButton(onClick = { store.perform { store.activeOwner?.let { open(it) } } }) { Text("Open my feedback") }
        }
    }
    if (recipient.isEmpty()) return
    for (message in messages) {
        Text("${message.getLong("timeMs") / 1000.0} s · ${message.getString("body")}")
        if (message.getBoolean("resolved")) Text("Resolved")
        else TextButton(onClick = { change(JSONObject().put("action", "resolve").put("id", message.getString("id"))) }) { Text("Resolve") }
    }
    OutlinedTextField(seconds, { seconds = it }, label = { Text("Recording time in seconds") })
    OutlinedTextField(draft, { draft = it }, label = { Text("Feedback message") })
    val position = seconds.toDoubleOrNull()?.takeIf { it in 0.0..90000.0 }
    Button(enabled = position != null && draft.isNotBlank() && !store.busy, onClick = {
        change(JSONObject().put("action", "reply").put("id", UUID.randomUUID().toString())
            .put("body", draft).put("timeMs", Math.round((position ?: 0.0) * 1000)))
    }) { Text("Send reply") }
    if (!lesson.optBoolean("author")) {
        val muted = people.firstOrNull()?.optBoolean("muted") == true
        TextButton(onClick = { change(JSONObject().put("action", "mute").put("muted", !muted)) }) {
            Text(if (muted) "Unmute thread" else "Mute thread")
        }
    }
}
