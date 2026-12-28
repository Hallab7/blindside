import football.blindside.contracts.decodeSessionCommand
import kotlinx.serialization.json.Json

fun main() {
    val command = decodeSessionCommand(System.`in`.bufferedReader().readText())
    print(Json.encodeToString(command))
}
